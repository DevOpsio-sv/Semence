import { createCookie, redirect } from "react-router";
import { adminAuthEnabled, isLoopbackHost } from "../runtime/environment.server";
import { passwordHash, timingSafeEqual, verifyPassword } from "./password";

export type AdminUser = { id: string; email: string; displayName: string; role: "owner" | "manager" };

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const SESSION_TTL_SECONDS = 60 * 60 * 8;

export { passwordHash, verifyPassword };

function bytes(value: string) {
  return new TextEncoder().encode(value);
}

function hex(buffer: ArrayBuffer | Uint8Array) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sign(value: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes(value)));
}

function sessionCookie(request: Request) {
  const url = new URL(request.url);
  return createCookie("semence_admin", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: url.protocol === "https:",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function localAdminEnabled(env: Env, request: URL) {
  return adminAuthEnabled(env, request);
}

export function adminSecret(env: Env) {
  const secret = env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("ADMIN_SESSION_SECRET is missing or too short.");
  return secret;
}

export function safeAdminNext(value: string | null | undefined) {
  const next = (value ?? "").trim();
  if (!next.startsWith("/admin")) return "/admin";
  if (next.startsWith("//") || next.includes("\\") || next.includes("://")) return "/admin";
  const path = next.split("?")[0] ?? next;
  if (path === "/admin/login" || path === "/admin/logout" || path.startsWith("/admin/login/") || path.startsWith("/admin/logout/")) {
    return "/admin";
  }
  return next;
}

export async function createSession(db: D1Database, userId: string, env: Env, request: Request) {
  const id = hex(crypto.getRandomValues(new Uint8Array(32)));
  const csrf = hex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await db.prepare(`INSERT INTO admin_sessions (id, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(id, userId, csrf, expires).run();
  const sig = await sign(id, adminSecret(env));
  return { cookie: await sessionCookie(request).serialize(`${id}.${sig}`), csrf };
}

export async function destroySession(db: D1Database, request: Request, env: Env) {
  const raw = await sessionCookie(request).parse(request.headers.get("Cookie"));
  if (typeof raw === "string") {
    const [id, sig] = raw.split(".");
    if (id && sig) {
      const expected = await sign(id, adminSecret(env));
      if (timingSafeEqual(sig, expected)) {
        await db.prepare("UPDATE admin_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND revoked_at IS NULL").bind(id).run();
      }
    }
  }
  return await sessionCookie(request).serialize("", { maxAge: 0 });
}

export async function readSession(db: D1Database, request: Request, env: Env) {
  const raw = await sessionCookie(request).parse(request.headers.get("Cookie"));
  if (typeof raw !== "string") return null;
  const [id, sig] = raw.split(".");
  if (!id || !sig) return null;
  const expected = await sign(id, adminSecret(env));
  if (!timingSafeEqual(sig, expected)) return null;
  const now = new Date().toISOString();
  return await db.prepare(`
    SELECT s.id as session_id, s.csrf_token, u.id, u.email, u.display_name as displayName, u.role
    FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
    WHERE s.id = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND u.active = 1
  `).bind(id, now).first<{ session_id: string; csrf_token: string; id: string; email: string; displayName: string; role: "owner" | "manager" }>();
}

export async function requireAdmin(db: D1Database, request: Request, env: Env) {
  const url = new URL(request.url);
  if (!adminAuthEnabled(env, url)) {
    throw redirect("/admin/login?disabled=1");
  }
  const session = await readSession(db, request, env);
  if (!session) throw redirect(`/admin/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  return session;
}

export async function requireCsrf(request: Request, session: { csrf_token: string }) {
  const form = await request.clone().formData();
  const token = form.get("_csrf");
  if (typeof token !== "string" || !timingSafeEqual(token, session.csrf_token)) {
    throw new Response("Invalid CSRF token", { status: 403 });
  }
  return form;
}

export function clientIp(request: Request) {
  return request.headers.get("CF-Connecting-IP")
    || request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim()
    || "unknown";
}

export async function loginBlocked(db: D1Database, email: string, ip: string) {
  const since = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
  const row = await db.prepare(`
    SELECT COUNT(*) AS failures FROM admin_login_attempts
    WHERE email = ? AND ip = ? AND succeeded = 0 AND attempted_at > ?
  `).bind(email, ip, since).first<{ failures: number }>();
  return (row?.failures ?? 0) >= LOGIN_MAX_FAILURES;
}

export async function recordLoginAttempt(db: D1Database, email: string, ip: string, succeeded: boolean) {
  await db.prepare(`INSERT INTO admin_login_attempts (email, ip, succeeded) VALUES (?, ?, ?)`)
    .bind(email, ip, succeeded ? 1 : 0).run();
}

export async function audit(db: D1Database, entry: {
  actor: AdminUser; action: string; entityType: string; entityId?: string | null; summary: string; before?: unknown; after?: unknown;
}) {
  await db.prepare(`
    INSERT INTO admin_audit_log (actor_user_id, actor_email, action, entity_type, entity_id, summary, before_json, after_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    entry.actor.id, entry.actor.email, entry.action, entry.entityType, entry.entityId ?? null, entry.summary,
    entry.before === undefined ? null : JSON.stringify(entry.before),
    entry.after === undefined ? null : JSON.stringify(entry.after),
  ).run();
}

export { isLoopbackHost };
