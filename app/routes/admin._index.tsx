import type { Route } from "./+types/admin._index";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const stats = await db.batch([
    db.prepare("SELECT COUNT(*) as c FROM catalogue_products"),
    db.prepare("SELECT COUNT(*) as c FROM catalogue_products WHERE publication_status='draft'"),
    db.prepare("SELECT COUNT(*) as c FROM catalogue_products WHERE publication_status='published'"),
    db.prepare("SELECT COUNT(*) as c FROM catalogue_products WHERE publication_status='archived'"),
    db.prepare("SELECT COUNT(*) as c FROM catalogue_public_images"),
    db.prepare("SELECT COUNT(*) as c FROM catalogue_products p WHERE NOT EXISTS (SELECT 1 FROM catalogue_public_images i WHERE i.product_id=p.id) AND NOT EXISTS (SELECT 1 FROM catalogue_public_product_media_map m WHERE m.product_id=p.id)"),
    db.prepare("SELECT COUNT(*) as c FROM catalogue_variants"),
    db.prepare("SELECT COUNT(*) as c FROM catalogue_variants v WHERE NOT EXISTS (SELECT 1 FROM inventory_movements m WHERE m.sku=v.sku)"),
    db.prepare("SELECT COUNT(*) as c FROM inventory_balances WHERE available_units <= 5"),
    db.prepare("SELECT COUNT(*) as c FROM catalogue_products p WHERE p.description IS NULL OR trim(p.description)=''"),
    db.prepare("SELECT COUNT(*) as c FROM orders"),
    db.prepare("SELECT COUNT(*) as c FROM orders WHERE order_status IN ('pending_confirmation','confirmed','processing')"),
    db.prepare("SELECT COUNT(*) as c FROM orders WHERE payment_status='paid' AND shipment_status='unshipped'"),
    db.prepare("SELECT COALESCE(SUM(total_minor),0) as c FROM orders WHERE payment_status='paid'"),
  ]);
  const n = (i:number)=> Number((stats[i].results?.[0] as {c?:number}|undefined)?.c ?? 0);
  type AuditRow={id:number;action:string;entity_type:string;entity_id:string|null;summary:string;created_at:string;actor_email:string|null};
  const recent = await db.prepare("SELECT id, action, entity_type, entity_id, summary, created_at, actor_email FROM admin_audit_log ORDER BY id DESC LIMIT 10").all<AuditRow>();
  const body = `
  <h1>Табло</h1>
  <p class="muted">Реални данни от базата. Приходите включват само поръчки с потвърдено плащане.</p>
  <div class="stats">
    <div class="card stat"><span class="muted">Всички продукти</span><strong>${n(0)}</strong></div>
    <div class="card stat"><span class="muted">Чернови</span><strong>${n(1)}</strong></div>
    <div class="card stat"><span class="muted">Публикувани</span><strong>${n(2)}</strong></div>
    <div class="card stat"><span class="muted">Архивирани</span><strong>${n(3)}</strong></div>
    <div class="card stat"><span class="muted">Варианти / SKU</span><strong>${n(6)}</strong></div>
    <div class="card stat"><span class="muted">Без снимка</span><strong>${n(5)}</strong></div>
    <div class="card stat"><span class="muted">Неизвестна наличност</span><strong>${n(7)}</strong></div>
    <div class="card stat"><span class="muted">Ниска наличност (<=5)</span><strong>${n(8)}</strong></div>
    <div class="card stat"><span class="muted">Без описание</span><strong>${n(9)}</strong></div>
    <div class="card stat"><span class="muted">Оригинални пакетажи</span><strong>${n(4)}</strong></div>
    <div class="card stat"><span class="muted">Поръчки</span><strong>${n(10)}</strong></div>
    <div class="card stat"><span class="muted">Чакащи поръчки</span><strong>${n(11)}</strong></div>
    <div class="card stat"><span class="muted">За изпращане</span><strong>${n(12)}</strong></div>
    <div class="card stat"><span class="muted">Приход (платени)</span><strong>${(n(13)/100).toFixed(2)} €</strong></div>
  </div>
  <div class="grid">
    <div class="card"><h2>Бързи действия</h2>
      <p><a class="btn" href="/admin/products">Управление на продукти</a></p>
      <p><a class="btn secondary" href="/admin/inventory">Наличности</a></p>
      <p><a class="btn secondary" href="/admin/orders">Поръчки и доставки</a></p>
      <p><a class="btn secondary" href="/admin/settings">Настройки</a></p>
    </div>
    <div class="card"><h2>Внимание</h2>
      <ul>
        <li>${n(5)} продукта без снимка/медия.</li>
        <li>${n(7)} варианта с неизвестна наличност (няма запис в складовия дневник).</li>
        <li>${n(8)} варианта с ниска наличност.</li>
        <li>${n(9)} продукта без описание.</li>
      </ul>
    </div>
  </div>
  <div class="card"><h2>Последни действия</h2>
    ${(recent.results||[]).length ? `<table><thead><tr><th>Време</th><th>Потребител</th><th>Действие</th><th>Обект</th><th>Описание</th></tr></thead><tbody>
      ${(recent.results||[]).map((r:AuditRow)=>`<tr><td>${r.created_at}</td><td>${r.actor_email ?? ""}</td><td>${r.action}</td><td>${r.entity_type} ${r.entity_id ?? ""}</td><td>${r.summary}</td></tr>`).join("")}
    </tbody></table>` : '<p class="muted">Все още няма записани действия.</p>'}
  </div>`;
  return { html: adminPage("Табло — Семенце админ", body, user, session.csrf_token, new URL(request.url).pathname) };
}
export default function AdminIndex({ loaderData }: Route.ComponentProps){ return <AdminHtml html={loaderData.html} />; }
