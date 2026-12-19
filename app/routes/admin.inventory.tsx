import type { Route } from "./+types/admin.inventory";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";

function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const { results } = await db.prepare(`
    SELECT v.sku, p.id as product_id, p.name, p.publication_status, b.available_units, b.physical_units, b.reserved_units, b.version,
      CASE WHEN b.sku IS NULL THEN 1 ELSE 0 END as unknown_stock
    FROM catalogue_variants v
    JOIN catalogue_products p ON p.id=v.product_id
    LEFT JOIN inventory_balances b ON b.sku=v.sku
    ORDER BY unknown_stock DESC, b.available_units ASC, p.name ASC
    LIMIT 500
  `).all<{sku:string;product_id:string;name:string;publication_status:string;available_units:number|null;physical_units:number|null;reserved_units:number|null;version:number|null;unknown_stock:number}>();
  const body = `
    <h1>Наличности</h1>
    <div class="card"><p class="muted">Неизвестна наличност = няма запис в складовия дневник. Това не е нула. Нула/корекция се записва само чрез изрично действие.</p>
    <table><thead><tr><th>Продукт</th><th>SKU</th><th>Наличност</th><th>Детайл</th><th></th></tr></thead><tbody>
      ${(results||[]).map((r)=>`<tr>
        <td>${esc(r.name)}<div class="muted">${esc(r.product_id)}</div></td>
        <td>${esc(r.sku)}</td>
        <td>${r.unknown_stock ? '<span class="warn">Неизвестна</span>' : esc(r.available_units)}</td>
        <td>${r.unknown_stock ? '—' : `физически ${r.physical_units}, резервирани ${r.reserved_units}, версия ${r.version}`}</td>
        <td><a class="btn secondary" href="/admin/products/${encodeURIComponent(r.product_id)}">Отвори</a></td>
      </tr>`).join("")}
    </tbody></table></div>`;
  return { html: adminPage("Наличности — Семенце админ", body, user, session.csrf_token) };
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={(loaderData as {html:string}).html} />; }


