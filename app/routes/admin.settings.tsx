import type { Route } from "./+types/admin.settings";
import { redirect } from "react-router";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { getSettings, updateSetting } from "../modules/commerce/settings.server";
import { myposConfigured } from "../modules/payments/mypos.server";
import { speedyConfigured } from "../modules/delivery/speedy.server";

function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, user, session, env } = await adminContext(context, request);
  const settings = await getSettings(db);
  const pages = await db.prepare("SELECT slug, title, body, publication_status, approval_status FROM legal_pages ORDER BY slug").all<Record<string, unknown>>();
  const body = `
    <h1>Настройки</h1>
    <div class="card"><h2>Интеграции</h2>
      <p>myPOS: ${myposConfigured(env) ? "credentials present" : "credentials missing — card payments stay disabled"}</p>
      <p>Speedy: ${speedyConfigured(env) ? "credentials present" : "credentials missing — live rates and labels stay disabled"}</p>
      <p>Известия: ${env.NOTIFY_API_KEY ? "provider configured" : "provider missing — DEV does not send customer email"}</p>
    </div>
    <div class="card"><h2>Търговски настройки</h2>
      <form method="post">
        <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        ${Object.values(settings).map((row)=>`<label>${esc(row.key)} <small>${esc(row.approval_status)}</small>
          <input name="${esc(row.key)}" value="${esc(row.value)}"/></label>`).join("")}
        <button class="btn" type="submit">Запази</button>
      </form>
    </div>
    <div class="card"><h2>Правни страници</h2>
      ${(pages.results||[]).map((page)=>`<form method="post" class="card">
        <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <input type="hidden" name="intent" value="legal"/>
        <input type="hidden" name="slug" value="${esc(page.slug)}"/>
        <h3>${esc(page.title)}</h3>
        <p class="warn">${esc(page.approval_status)} · ${esc(page.publication_status)}</p>
        <textarea name="body" rows="5">${esc(page.body)}</textarea>
        <label>Статус<select name="publication_status"><option value="draft">draft</option><option value="published" ${page.publication_status==="published"?"selected":""}>published</option></select></label>
        <label>Одобрение<select name="approval_status"><option value="needs_legal_approval">needs_legal_approval</option><option value="approved" ${page.approval_status==="approved"?"selected":""}>approved</option></select></label>
        <button class="btn secondary" type="submit">Запази страницата</button>
      </form>`).join("")}
    </div>`;
  return { html: adminPage("Настройки — Семенце админ", body, user, session.csrf_token) };
}

export async function action({ request, context }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  if (form.get("intent") === "legal") {
    await db.prepare(`UPDATE legal_pages SET body = ?, publication_status = ?, approval_status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE slug = ?`)
      .bind(String(form.get("body") || ""), String(form.get("publication_status") || "draft"), String(form.get("approval_status") || "needs_legal_approval"), String(form.get("slug") || "")).run();
  } else {
    const settings = await getSettings(db);
    for (const key of Object.keys(settings)) {
      if (!form.has(key)) continue;
      const value = String(form.get(key) || "").trim() || null;
      await updateSetting(db, key, value, "needs_merchant_approval");
    }
  }
  await audit(db, { actor: user, action: "settings.update", entityType: "settings", summary: "Обновени настройки" });
  return redirect("/admin/settings");
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={loaderData.html} />; }
