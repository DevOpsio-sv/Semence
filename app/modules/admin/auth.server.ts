import { createCookie, redirect } from "react-router";
import { adminAuthEnabled, isLoopbackHost } from "../runtime/environment.server";

export type AdminUser = { id: string; email: string; displayName: string; role: "owner" | "manager" };

const PBKDF2_ITERATIONS = 210_000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;

function bytes(value: string) {
  return new TextEncoder().encode(value);
}

function hex(buffer: ArrayBuffer | Uint8Array) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(value: string) {
  const bytesOut = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytesOut.length; index += 1) {
    bytesOut[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytesOut;
}

function timingSafeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}

async function sha256(value: string) {
  return hex(await crypto.subtle.digest("SHA-256", bytes(value)));
}

async function sign(value: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes(value)));
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", bytes(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations },
    key,
    256,
  );
  return hex(bits);
}

function sessionCookie(request: Request) {
  const url = new URL(request.url);
  return createCookie("semence_admin", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: url.protocol === "https:",
  });
}

export async function passwordHash(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const digest = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$sha256$${PBKDF2_ITERATIONS}$${hex(salt)}$${digest}`;
}

export async function verifyPassword(password: string, stored: string) {
  const parts = stored.split("$");
  if (parts[0] === "pbkdf2" && parts[1] === "sha256" && parts[2] && parts[3] && parts[4]) {
    const iterations = Number(parts[2]);
    if (!Number.isInteger(iterations) || iterations < 100_000) return false;
    const digest = await pbkdf2(password, fromHex(parts[3]), iterations);
    return timingSafeEqual(digest, parts[4]);
  }
  if (parts[0] === "sha256" && parts[1] && parts[2]) {
    return timingSafeEqual(await sha256(`${parts[1]}:${password}`), parts[2]);
  }
  return false;
}

export function localAdminEnabled(env: Env, request: URL) {
  return adminAuthEnabled(env, request);
}

export function adminSecret(env: Env) {
  const secret = env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("ADMIN_SESSION_SECRET is missing or too short.");
  return secret;
}

export async function createSession(db: D1Database, userId: string, env: Env, request: Request) {
  const id = hex(crypto.getRandomValues(new Uint8Array(32)));
  const csrf = hex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 8).toISOString();
  await db.prepare(`INSERT INTO admin_sessions (id, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(id, userId, csrf, expires).run();
  const sig = await sign(id, adminSecret(env));
  return { cookie: await sessionCookie(request).serialize(`${id}.${sig}`), csrf };
}

export async function destroySession(db: D1Database, request: Request, _env: Env) {
  const raw = await sessionCookie(request).parse(request.headers.get("Cookie"));
  const id = typeof raw === "string" ? raw.split(".")[0] : null;
  if (id) await db.prepare("UPDATE admin_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND revoked_at IS NULL").bind(id).run();
  return await sessionCookie(request).serialize("", { maxAge: 0 });
}

export async function readSession(db: D1Database, request: Request, env: Env) {
  const raw = await sessionCookie(request).parse(request.headers.get("Cookie"));
  if (typeof raw !== "string") return null;
  const [id, sig] = raw.split(".");
  if (!id || !sig) return null;
  const expected = await sign(id, adminSecret(env));
  if (!timingSafeEqual(sig, expected)) return null;
  return await db.prepare(`
    SELECT s.id as session_id, s.csrf_token, u.id, u.email, u.display_name as displayName, u.role
    FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
    WHERE s.id = ? AND s.revoked_at IS NULL AND s.expires_at > datetime('now') AND u.active = 1
  `).bind(id).first<{ session_id: string; csrf_token: string; id: string; email: string; displayName: string; role: "owner" | "manager" }>();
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
  if (typeof token !== "string" || token !== session.csrf_token) {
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
