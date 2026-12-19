import { createCookie, redirect } from "react-router";

export type AdminUser = { id: string; email: string; displayName: string; role: "owner" | "manager" };

const sessionCookie = createCookie("semence_admin", {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  secure: false, // local dev only; Cloudflare Access handles prod later
});

function bytes(value: string) {
  return new TextEncoder().encode(value);
}

function hex(buffer: ArrayBuffer | Uint8Array) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string) {
  return hex(await crypto.subtle.digest("SHA-256", bytes(value)));
}

async function sign(value: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes(value)));
}

export async function passwordHash(password: string) {
  // Local-dev credential hash; production auth will use Cloudflare Access / stronger verifier.
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const digest = await sha256(`${salt}:${password}`);
  return `sha256$${salt}$${digest}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [kind, salt, digest] = stored.split("$");
  if (kind !== "sha256" || !salt || !digest) return false;
  return (await sha256(`${salt}:${password}`)) === digest;
}

export function localAdminEnabled(env: Env, request: URL) {
  const hostname = request.hostname;
  const local = hostname === "127.0.0.1" || hostname === "localhost";
  return local && env.ADMIN_LOCAL_AUTH_ENABLED === "true";
}

export function adminSecret(env: Env) {
  const secret = env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("ADMIN_SESSION_SECRET is missing or too short.");
  return secret;
}

export async function createSession(db: D1Database, userId: string, env: Env) {
  const id = hex(crypto.getRandomValues(new Uint8Array(32)));
  const csrf = hex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 8).toISOString();
  await db.prepare(`INSERT INTO admin_sessions (id, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(id, userId, csrf, expires).run();
  const sig = await sign(id, adminSecret(env));
  return { cookie: await sessionCookie.serialize(`${id}.${sig}`), csrf };
}

export async function destroySession(db: D1Database, request: Request, _env: Env) {
  const raw = await sessionCookie.parse(request.headers.get("Cookie"));
  const id = typeof raw === "string" ? raw.split(".")[0] : null;
  if (id) await db.prepare("UPDATE admin_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND revoked_at IS NULL").bind(id).run();
  return await sessionCookie.serialize("", { maxAge: 0 });
}

export async function readSession(db: D1Database, request: Request, env: Env) {
  const raw = await sessionCookie.parse(request.headers.get("Cookie"));
  if (typeof raw !== "string") return null;
  const [id, sig] = raw.split(".");
  if (!id || !sig) return null;
  const expected = await sign(id, adminSecret(env));
  if (sig !== expected) return null;
  return await db.prepare(`
    SELECT s.id as session_id, s.csrf_token, u.id, u.email, u.display_name as displayName, u.role
    FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
    WHERE s.id = ? AND s.revoked_at IS NULL AND s.expires_at > datetime('now') AND u.active = 1
  `).bind(id).first<{ session_id: string; csrf_token: string; id: string; email: string; displayName: string; role: "owner" | "manager" }>();
}

export async function requireAdmin(db: D1Database, request: Request, env: Env) {
  const url = new URL(request.url);
  if (!localAdminEnabled(env, url)) {
    // Cloudflare Access integration point: in non-local env require Access headers/JWT (not configured here).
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

