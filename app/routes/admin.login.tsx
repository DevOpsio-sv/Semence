import type { Route } from "./+types/admin.login";
import { htmlSecurityHeaders } from "../lib/security";
import { adminPage } from "../modules/admin/ui.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import {
  adminSecret, audit, clientIp, createSession, localAdminEnabled, loginBlocked, passwordHash,
  recordLoginAttempt, safeAdminNext, verifyPassword,
} from "../modules/admin/auth.server";
import { timingSafeEqual } from "../modules/admin/password";
import { data, redirect } from "react-router";
import { AdminHtml } from "../components/AdminHtml";

function csrfCookie(request: Request, token: string, clear = false) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const maxAge = clear ? "; Max-Age=0" : "";
  return `semence_admin_login_csrf=${token}; Path=/; HttpOnly; SameSite=Lax${secure}${maxAge}`;
}

function readCookie(request: Request, name: string) {
  const raw = request.headers.get("Cookie") ?? "";
  const match = raw.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]!));
}

export function headers() { return htmlSecurityHeaders(); }

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env;
  const url = new URL(request.url);
  const enabled = localAdminEnabled(env, url);
  const disabled = url.searchParams.get("disabled");
  const err = url.searchParams.get("error");
  const next = safeAdminNext(url.searchParams.get("next"));
  let secretReady = true;
  try { adminSecret(env); } catch { secretReady = false; }
  const csrf = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const action = next === "/admin" ? "/admin/login" : `/admin/login?next=${encodeURIComponent(next)}`;
  const body = `<div class="card" style="max-width:520px;margin:40px auto">
    <h1>Вход в администрацията</h1>
    ${disabled ? '<p class="error">Админ достъпът е изключен в тази среда.</p>' : ""}
    ${!enabled ? '<p class="muted">Административният вход е изключен.</p>' : ""}
    ${enabled && !secretReady ? '<p class="error">Липсва конфигурация за административна сесия.</p>' : ""}
    ${err === "locked" ? '<p class="error">Твърде много неуспешни опити. Опитайте отново по-късно.</p>' : ""}
    ${err && err !== "locked" ? '<p class="error">Невалиден имейл или парола.</p>' : ""}
    ${enabled && secretReady ? `<form method="post" action="${escapeHtml(action)}">
      <input type="hidden" name="_csrf" value="${csrf}"/>
      <input type="hidden" name="next" value="${escapeHtml(next)}"/>
      <label>Имейл<input name="email" type="email" autocomplete="username" required /></label>
      <label>Парола<input name="password" type="password" autocomplete="current-password" required /></label>
      <button class="btn" type="submit">Вход</button>
    </form>` : ""}
  </div>`;
  return data(
    { html: adminPage("Вход — Семенце админ", body) },
    { headers: { "Set-Cookie": csrfCookie(request, csrf) } },
  );
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env;
  const url = new URL(request.url);
  if (!localAdminEnabled(env, url)) return redirect("/admin/login?disabled=1");
  try {
    adminSecret(env);
    const form = await request.formData();
    const csrf = String(form.get("_csrf") || "");
    const cookieCsrf = readCookie(request, "semence_admin_login_csrf");
    if (!csrf || !cookieCsrf || !timingSafeEqual(csrf, cookieCsrf)) {
      return redirect("/admin/login?error=1");
    }
    const email = String(form.get("email") || "").toLowerCase().trim();
    const password = String(form.get("password") || "");
    const next = safeAdminNext(String(form.get("next") || url.searchParams.get("next") || ""));
    const ip = clientIp(request);
    if (await loginBlocked(env.DB, email, ip)) return redirect("/admin/login?error=locked");
    const user = await env.DB.prepare("SELECT id, email, display_name, role, password_hash, active FROM admin_users WHERE email = ?")
      .bind(email).first<{ id: string; email: string; display_name: string; role: "owner" | "manager"; password_hash: string; active: number }>();
    if (!user || !user.active || !(await verifyPassword(password, user.password_hash))) {
      await recordLoginAttempt(env.DB, email, ip, false);
      await env.DB.prepare(`INSERT INTO admin_audit_log (actor_email, action, entity_type, summary) VALUES (?, 'admin.login.failed', 'session', ?)`)
        .bind(email, "Неуспешен административен вход").run();
      return redirect("/admin/login?error=1");
    }
    if (user.password_hash.startsWith("sha256$")) {
      await env.DB.prepare("UPDATE admin_users SET password_hash = ? WHERE id = ?")
        .bind(await passwordHash(password), user.id).run();
    }
    await recordLoginAttempt(env.DB, email, ip, true);
    const session = await createSession(env.DB, user.id, env, request);
    await audit(env.DB, {
      actor: { id: user.id, email: user.email, displayName: user.display_name, role: user.role },
      action: "admin.login", entityType: "session", summary: "Успешен административен вход",
    });
    const headers = new Headers();
    headers.append("Set-Cookie", session.cookie);
    headers.append("Set-Cookie", csrfCookie(request, "", true));
    return redirect(next, { headers });
  } catch (error) {
    console.error("admin login failed", error);
    return redirect("/admin/login?error=1");
  }
}

export default function AdminLogin({ loaderData }: Route.ComponentProps) {
  return <AdminHtml html={loaderData.html} />;
}
