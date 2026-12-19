import type { Route } from "./+types/admin.login";
import { htmlSecurityHeaders } from "../lib/security";
import { adminPage } from "../modules/admin/ui.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import { createSession, localAdminEnabled, passwordHash, verifyPassword } from "../modules/admin/auth.server";
import { redirect } from "react-router";
import { AdminHtml } from "../components/AdminHtml";

async function ensureLocalAdmin(db: D1Database, env: Env) {
  const email = (env.ADMIN_LOCAL_EMAIL || "admin@semence.local").toLowerCase();
  const password = env.ADMIN_LOCAL_PASSWORD || "SemenceLocal!2026";
  const name = env.ADMIN_LOCAL_NAME || "Локален администратор";
  const existing = await db.prepare("SELECT id FROM admin_users WHERE email = ?").bind(email).first<{id:string}>();
  if (!existing) {
    await db.prepare("INSERT INTO admin_users (id,email,display_name,role,password_hash,active) VALUES (?,?,?,?,?,1)")
      .bind(crypto.randomUUID(), email, name, "owner", await passwordHash(password)).run();
  }
  return { email, password };
}

export function headers() { return htmlSecurityHeaders(); }

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = (context as {get:(k:unknown)=>unknown}).get(cloudflareEnv) as Env;
  const url = new URL(request.url);
  const enabled = localAdminEnabled(env, url);
  const seeded = enabled ? await ensureLocalAdmin(env.DB, env) : null;
  const disabled = url.searchParams.get("disabled");
  const err = url.searchParams.get("error");
  const body = `<div class="card" style="max-width:520px;margin:40px auto">
    <h1>Вход в администрацията</h1>
    ${disabled ? '<p class="error">Админ достъпът е активен само в локална среда. За продукция използвайте Cloudflare Access.</p>' : ""}
    ${!enabled ? '<p class="muted">Локалният админ вход е изключен.</p>' : ""}
    ${err ? '<p class="error">Невалиден имейл или парола.</p>' : ""}
    ${enabled ? `<form method="post">
      <label>Имейл<input name="email" type="email" autocomplete="username" required value="${seeded?.email ?? ""}"/></label>
      <label>Парола<input name="password" type="password" autocomplete="current-password" required /></label>
      <p class="muted">Локална среда. По подразбиране: ${seeded?.email} / ${seeded?.password}</p>
      <button class="btn" type="submit">Вход</button>
    </form>` : ""}
  </div>`;
  return { html: adminPage("Вход — Семенце админ", body) };
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = (context as {get:(k:unknown)=>unknown}).get(cloudflareEnv) as Env;
  const url = new URL(request.url);
  try {
    if (!localAdminEnabled(env, url)) return redirect("/admin/login?disabled=1");
    const form = await request.formData();
    const email = String(form.get("email") || "").toLowerCase().trim();
    const password = String(form.get("password") || "");
    const user = await env.DB.prepare("SELECT id, password_hash, active FROM admin_users WHERE email = ?").bind(email).first<{id:string;password_hash:string;active:number}>();
    if (!user || !user.active || !(await verifyPassword(password, user.password_hash))) return redirect("/admin/login?error=1");
    const session = await createSession(env.DB, user.id, env);
    return redirect(url.searchParams.get("next") || "/admin", { headers: { "Set-Cookie": session.cookie } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return redirect(`/admin/login?error=${encodeURIComponent(msg)}`);
  }
}

export default function AdminLogin({ loaderData }: Route.ComponentProps) {
  return <AdminHtml html={loaderData.html} />;
}
