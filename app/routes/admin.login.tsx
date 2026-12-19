import type { Route } from "./+types/admin.login";
import { htmlSecurityHeaders } from "../lib/security";
import { adminPage } from "../modules/admin/ui.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import {
  clientIp, createSession, localAdminEnabled, loginBlocked, passwordHash, recordLoginAttempt, verifyPassword, audit,
} from "../modules/admin/auth.server";
import { isLoopbackHost } from "../modules/runtime/environment.server";
import { data, redirect } from "react-router";
import { AdminHtml } from "../components/AdminHtml";

async function ensureLocalAdmin(db: D1Database, env: Env, request: Request) {
  if (!isLoopbackHost(new URL(request.url).hostname)) return null;
  const email = (env.ADMIN_LOCAL_EMAIL || "admin@semence.local").toLowerCase();
  const password = env.ADMIN_LOCAL_PASSWORD || "SemenceLocal!2026";
  const name = env.ADMIN_LOCAL_NAME || "Локален администратор";
  const existing = await db.prepare("SELECT id, password_hash FROM admin_users WHERE email = ?").bind(email).first<{id:string; password_hash:string}>();
  if (!existing) {
    await db.prepare("INSERT INTO admin_users (id,email,display_name,role,password_hash,active) VALUES (?,?,?,?,?,1)")
      .bind(crypto.randomUUID(), email, name, "owner", await passwordHash(password)).run();
  }
  return { email, password };
}

function csrfCookie(request: Request, token: string) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `semence_admin_login_csrf=${token}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

function readCookie(request: Request, name: string) {
  const raw = request.headers.get("Cookie") ?? "";
  const match = raw.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}

export function headers() { return htmlSecurityHeaders(); }

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = (context as {get:(k:unknown)=>unknown}).get(cloudflareEnv) as Env;
  const url = new URL(request.url);
  const enabled = localAdminEnabled(env, url);
  const seeded = enabled ? await ensureLocalAdmin(env.DB, env, request) : null;
  const disabled = url.searchParams.get("disabled");
  const err = url.searchParams.get("error");
  const csrf = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const localHint = seeded
    ? `<p class="muted">Локална среда. По подразбиране: ${seeded.email} / ${seeded.password}</p>`
    : "";
  const body = `<div class="card" style="max-width:520px;margin:40px auto">
    <h1>Вход в администрацията</h1>
    ${disabled ? '<p class="error">Админ достъпът е изключен в тази среда.</p>' : ""}
    ${!enabled ? '<p class="muted">Административният вход е изключен.</p>' : ""}
    ${err === "locked" ? '<p class="error">Твърде много неуспешни опити. Опитайте отново по-късно.</p>' : ""}
    ${err && err !== "locked" ? '<p class="error">Невалиден имейл или парола.</p>' : ""}
    ${enabled ? `<form method="post">
      <input type="hidden" name="_csrf" value="${csrf}"/>
      <label>Имейл<input name="email" type="email" autocomplete="username" required value="${seeded?.email ?? ""}"/></label>
      <label>Парола<input name="password" type="password" autocomplete="current-password" required /></label>
      ${localHint}
      <button class="btn" type="submit">Вход</button>
    </form>` : ""}
  </div>`;
  return data(
    { html: adminPage("Вход — Семенце админ", body) },
    { headers: { "Set-Cookie": csrfCookie(request, csrf) } },
  );
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = (context as {get:(k:unknown)=>unknown}).get(cloudflareEnv) as Env;
  const url = new URL(request.url);
  try {
    if (!localAdminEnabled(env, url)) return redirect("/admin/login?disabled=1");
    const form = await request.formData();
    const csrf = String(form.get("_csrf") || "");
    if (!csrf || csrf !== readCookie(request, "semence_admin_login_csrf")) {
      return redirect("/admin/login?error=1");
    }
    const email = String(form.get("email") || "").toLowerCase().trim();
    const password = String(form.get("password") || "");
    const ip = clientIp(request);
    if (await loginBlocked(env.DB, email, ip)) return redirect("/admin/login?error=locked");
    const user = await env.DB.prepare("SELECT id, email, display_name, role, password_hash, active FROM admin_users WHERE email = ?")
      .bind(email).first<{id:string;email:string;display_name:string;role:"owner"|"manager";password_hash:string;active:number}>();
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
    return redirect(url.searchParams.get("next") || "/admin", { headers: { "Set-Cookie": session.cookie } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return redirect(`/admin/login?error=${encodeURIComponent(msg)}`);
  }
}

export default function AdminLogin({ loaderData }: Route.ComponentProps) {
  return <AdminHtml html={loaderData.html} />;
}
