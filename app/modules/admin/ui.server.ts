import type { AdminUser } from "./auth.server";
import { cloudflareEnv } from "./context.server";
import { requireAdmin } from "./auth.server";

export async function adminContext(context: unknown, request: Request) {
  const ctx = context as { get: <T>(k: unknown) => T };
  const env = ctx.get(cloudflareEnv) as Env;
  const db = env.DB;
  const session = await requireAdmin(db, request, env);
  const user: AdminUser = { id: session.id, email: session.email, displayName: session.displayName, role: session.role };
  return { env, db, session, user };
}

export function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]!));
}

export function publicationLabel(status: unknown) {
  const value = String(status ?? "");
  if (value === "published") return "Публикуван";
  if (value === "archived") return "Архивиран";
  if (value === "draft") return "Чернова";
  return value;
}

export function inventoryModeLabel(mode: unknown) {
  const value = String(mode ?? "tracked");
  if (value === "untracked") return "Без складово проследяване";
  if (value === "unavailable") return "Недостъпен за поръчка";
  return "Проследявана";
}

const NAV = [
  ["/admin", "Табло"],
  ["/admin/products", "Продукти"],
  ["/admin/inventory", "Наличности"],
  ["/admin/orders", "Поръчки и доставки"],
  ["/admin/settings", "Настройки"],
  ["/admin/content", "Съдържание"],
] as const;

export function adminPage(title: string, body: string, user?: AdminUser, csrfToken?: string, currentPath = "") {
  if (!user) {
    return `<div class="admin-login">${body}</div>`;
  }
  const nav = NAV.map(([href, label]) => {
    const current = href === "/admin" ? currentPath === "/admin" : currentPath === href || currentPath.startsWith(`${href}/`);
    return `<a href="${href}"${current ? ' aria-current="page"' : ""}>${label}</a>`;
  }).join("");
  return `<div class="admin-app">
    <aside class="admin-sidebar">
      <a class="admin-brand" href="/admin">Семенце<span>Администрация</span></a>
      <nav>${nav}</nav>
      <a class="admin-store-link" href="/shop">Към магазина</a>
    </aside>
    <div class="admin-main">
      <header class="admin-topbar">
        <div>
          <strong>${escapeHtml(title.replace(/ — Семенце админ$/, "").replace(/ - Семенце админ$/, ""))}</strong>
        </div>
        <div class="admin-user">
          ${escapeHtml(user.displayName)} · ${escapeHtml(user.email)}
          <form class="inline" method="post" action="/admin/logout"><input type="hidden" name="_csrf" value="${escapeHtml(csrfToken ?? "")}"/><button class="btn secondary" type="submit">Изход</button></form>
        </div>
      </header>
      <main class="admin-content">${body}</main>
    </div>
  </div>`;
}
