import type { AdminUser } from "./auth.server";
import { cloudflareEnv } from "./context.server";
import { requireAdmin } from "./auth.server";

export async function adminContext(context: unknown, request: Request) {
  // context is RouterContextProvider
  const ctx = context as { get: <T>(k: unknown) => T };
  const env = ctx.get(cloudflareEnv) as Env;
  const db = env.DB;
  const session = await requireAdmin(db, request, env);
  const user: AdminUser = { id: session.id, email: session.email, displayName: session.displayName, role: session.role };
  return { env, db, session, user };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]!));
}

export function adminPage(title: string, body: string, user?: AdminUser, csrfToken?: string) {
  return `<style>
    .admin-shell{font-family:system-ui,-apple-system,Segoe UI,sans-serif;margin:0;background:#f7f3e8;color:#23331f}
    .admin-shell header{background:#315322;color:#fff;padding:12px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
    .admin-shell header a{color:#fff;text-decoration:none;font-weight:600} .admin-shell header nav{display:flex;gap:12px;flex-wrap:wrap}
    .admin-shell main{max-width:1200px;margin:0 auto;padding:16px} .admin-shell .card{background:#fff;border:1px solid #d8d2c2;border-radius:12px;padding:16px;margin:12px 0}
    .admin-shell table{width:100%;border-collapse:collapse} .admin-shell th,.admin-shell td{padding:8px;border-bottom:1px solid #ece7da;text-align:left;vertical-align:top}
    .admin-shell input,.admin-shell select,.admin-shell textarea{width:100%;padding:10px;border:1px solid #cfc7b6;border-radius:8px;font:inherit;box-sizing:border-box}
    .admin-shell label{display:block;margin:8px 0 4px;font-weight:600} .admin-shell .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
    .admin-shell .btn{display:inline-block;background:#47772b;color:#fff;border:none;padding:10px 14px;border-radius:999px;font:inherit;cursor:pointer;text-decoration:none}
    .admin-shell .btn.secondary{background:#ece7da;color:#23331f} .admin-shell .muted{color:#526447} .admin-shell .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
    .admin-shell .stat strong{display:block;font-size:28px} .admin-shell form.inline{display:inline} .admin-shell .warn{color:#8a4b00} .admin-shell .error{color:#9b2c2c}
    .admin-shell .toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:end}.admin-shell .toolbar > *{flex:1}
    @media (max-width:700px){.admin-shell table,.admin-shell thead,.admin-shell tbody,.admin-shell tr,.admin-shell th,.admin-shell td{display:block} .admin-shell thead{display:none} .admin-shell td{border:none;padding:4px 0} .admin-shell tr{border-bottom:1px solid #ece7da;padding:8px 0}}
  </style>
  <div class="admin-shell">
  <header><a href="/admin">Семенце админ</a><nav>
    <a href="/admin">Табло</a><a href="/admin/products">Продукти</a><a href="/admin/inventory">Наличности</a>
    <a href="/admin/orders">Поръчки и доставки</a><a href="/admin/settings">Настройки</a>
    <a href="/admin/content">Съдържание</a>
    <a href="/shop" target="_blank">Магазин</a></nav>
    <span style="margin-left:auto">${user ? `${escapeHtml(user.displayName)} (${escapeHtml(user.email)})` : ""}</span>
    ${user ? `<form class="inline" method="post" action="/admin/logout"><input type="hidden" name="_csrf" value="${escapeHtml(csrfToken ?? "")}"/><button class="btn secondary" type="submit">Изход</button></form>` : ""}
  </header><main><h1 class="sr-only">${escapeHtml(title)}</h1>${body}</main></div>`;
}

