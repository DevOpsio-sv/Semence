import type { Route } from "./+types/admin.settings";
import { redirect } from "react-router";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage, escapeHtml as esc } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { getSettings, updateSetting } from "../modules/commerce/settings.server";
import { myposConfigured } from "../modules/payments/mypos.server";
import { speedyConfigured } from "../modules/delivery/speedy.server";

const SETTING_LABELS: Record<string, string> = {
  merchant_name: "Име на магазина",
  merchant_legal_name: "Юридическо име",
  merchant_eik: "ЕИК",
  merchant_vat: "ДДС номер",
  merchant_address: "Адрес",
  contact_email: "Имейл за контакт",
  contact_phone: "Телефон",
  tax_mode: "Данъчен режим",
  tax_rate_bps: "ДДС в базисни точки",
  reservation_ttl_minutes: "Резервация на наличност (минути)",
  packaging_overhead_g: "Опаковка за доставка (грамове)",
  cod_enabled: "Наложен платеж",
  card_payments_enabled: "Плащане с карта",
  sales_enabled: "Продажбите са включени",
  notification_from: "Имейл на подателя",
};

const SETTING_ORDER = [
  "merchant_name", "merchant_legal_name", "merchant_eik", "merchant_vat", "merchant_address",
  "contact_email", "contact_phone", "notification_from",
  "tax_mode", "tax_rate_bps", "reservation_ttl_minutes", "packaging_overhead_g",
  "sales_enabled", "cod_enabled", "card_payments_enabled",
];

const BOOLEAN_KEYS = new Set(["cod_enabled", "card_payments_enabled", "sales_enabled"]);

function settingField(key: string, value: string | null) {
  const label = SETTING_LABELS[key] || key;
  if (BOOLEAN_KEYS.has(key)) {
    const on = value === "true";
    return `<label>${esc(label)}
      <select name="${esc(key)}">
        <option value="true" ${on ? "selected" : ""}>Да</option>
        <option value="false" ${on ? "" : "selected"}>Не</option>
      </select></label>`;
  }
  if (key === "tax_mode") {
    const current = value || "catalogue_prices_as_listed";
    return `<label>${esc(label)}
      <select name="${esc(key)}">
        <option value="catalogue_prices_as_listed" ${current === "catalogue_prices_as_listed" ? "selected" : ""}>Цените от каталога се показват както са посочени</option>
      </select></label>`;
  }
  const type = key === "tax_rate_bps" || key === "reservation_ttl_minutes" || key === "packaging_overhead_g" ? "number" : "text";
  return `<label>${esc(label)}<input name="${esc(key)}" type="${type}" value="${esc(value)}"/></label>`;
}

export function headers() { return htmlSecurityHeaders(); }

export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, user, session, env } = await adminContext(context, request);
  const settings = await getSettings(db);
  const pages = await db.prepare("SELECT slug, title, body, publication_status, approval_status FROM legal_pages ORDER BY slug").all<Record<string, unknown>>();
  const saved = new URL(request.url).searchParams.get("saved");
  const keys = [...SETTING_ORDER.filter((key) => settings[key]), ...Object.keys(settings).filter((key) => !SETTING_ORDER.includes(key))];
  const body = `
    <h1>Настройки</h1>
    ${saved ? '<p class="ok">Запазено.</p>' : ""}
    <div class="card"><h2>Интеграции</h2>
      <p>myPOS: ${myposConfigured(env) ? "конфигуриран" : "липсват данни — картовите плащания са изключени"}</p>
      <p>Speedy: ${speedyConfigured(env) ? "конфигуриран" : "липсват данни — тарифите и товарителниците са изключени"}</p>
      <p>Известия: ${env.NOTIFY_API_KEY ? "доставчикът е конфигуриран" : "няма конфигуриран доставчик за имейл"}</p>
    </div>
    <div class="card"><h2>Данни за магазина</h2>
      <form method="post">
        <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        ${keys.map((key) => settingField(key, settings[key]?.value ?? null)).join("")}
        <p><button class="btn" type="submit">Запази настройките</button></p>
      </form>
    </div>
    <div class="card"><h2>Правни страници</h2>
      ${(pages.results || []).map((page) => `<form method="post" class="legal-page">
        <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <input type="hidden" name="intent" value="legal"/>
        <input type="hidden" name="slug" value="${esc(page.slug)}"/>
        <h3>${esc(page.title)}</h3>
        <label>Текст<textarea name="body" rows="6">${esc(page.body)}</textarea></label>
        <div class="grid">
          <label>Статус<select name="publication_status">
            <option value="draft" ${page.publication_status === "draft" ? "selected" : ""}>Чернова</option>
            <option value="published" ${page.publication_status === "published" ? "selected" : ""}>Публикувана</option>
          </select></label>
          <label>Одобрение<select name="approval_status">
            <option value="needs_legal_approval" ${page.approval_status === "needs_legal_approval" ? "selected" : ""}>Чака правен преглед</option>
            <option value="approved" ${page.approval_status === "approved" ? "selected" : ""}>Одобрена</option>
          </select></label>
        </div>
        <p><button class="btn secondary" type="submit">Запази страницата</button></p>
      </form>`).join("")}
    </div>`;
  return { html: adminPage("Настройки — Семенце админ", body, user, session.csrf_token, new URL(request.url).pathname) };
}

export async function action({ request, context }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  if (form.get("intent") === "legal") {
    await db.prepare(`UPDATE legal_pages SET body = ?, publication_status = ?, approval_status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE slug = ?`)
      .bind(String(form.get("body") || ""), String(form.get("publication_status") || "draft"), String(form.get("approval_status") || "needs_legal_approval"), String(form.get("slug") || "")).run();
    await audit(db, { actor: user, action: "settings.legal", entityType: "legal_page", entityId: String(form.get("slug") || ""), summary: "Обновена правна страница" });
    return redirect("/admin/settings?saved=1");
  }
  const settings = await getSettings(db);
  for (const key of Object.keys(settings)) {
    if (!form.has(key)) continue;
    const raw = String(form.get(key) || "").trim();
    const value = BOOLEAN_KEYS.has(key) ? (raw === "true" ? "true" : "false") : (raw || null);
    await updateSetting(db, key, value, "approved");
  }
  await audit(db, { actor: user, action: "settings.update", entityType: "settings", summary: "Обновени настройки" });
  return redirect("/admin/settings?saved=1");
}

export default function Page({ loaderData }: Route.ComponentProps) {
  return <AdminHtml html={loaderData.html} />;
}
