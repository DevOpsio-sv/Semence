import type { Route } from "./+types/admin.products";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage, escapeHtml, publicationLabel } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const status = url.searchParams.get("status") || "";
  const where = ["1=1"];
  const bind: string[] = [];
  if (q) { where.push("(lower(p.name) LIKE ? OR lower(p.id) LIKE ? OR lower(p.slug) LIKE ?)"); bind.push(`%${q}%`,`%${q}%`,`%${q}%`); }
  if (status) { where.push("p.publication_status = ?"); bind.push(status); }
  const total = await db.prepare("SELECT COUNT(*) as c FROM catalogue_products").first<{ c: number }>();
  const { results } = await db.prepare(`
    SELECT p.id, p.name, p.slug, p.crop, p.publication_status,
      (SELECT COUNT(*) FROM catalogue_public_images i WHERE i.product_id=p.id) as packaging_images,
      (SELECT COUNT(*) FROM catalogue_public_product_media_map m WHERE m.product_id=p.id) as library_images,
      (SELECT MIN(v.sku) FROM catalogue_variants v WHERE v.product_id=p.id) as sku,
      (SELECT MIN(v.price_minor) FROM catalogue_variants v WHERE v.product_id=p.id) as price_minor
    FROM catalogue_products p WHERE ${where.join(" AND ")} ORDER BY p.name LIMIT 300
  `).bind(...bind).all<{id:string;name:string;slug:string;crop:string|null;publication_status:string;packaging_images:number;library_images:number;sku:string|null;price_minor:number|null}>();
  const body = `
    <h1>Продукти</h1>
    <div class="card">
      <form class="toolbar" method="get">
        <div><label>Търсене<input name="q" value="${escapeHtml(q)}" placeholder="име, ID, slug"/></label></div>
        <div><label>Статус<select name="status">
          <option value="">Всички</option>
          ${[["draft","Чернова"],["published","Публикуван"],["archived","Архивиран"]].map(([value,label])=>`<option value="${value}" ${status===value?"selected":""}>${label}</option>`).join("")}
        </select></label></div>
        <div style="flex:0"><label>&nbsp;</label><button class="btn" type="submit">Филтър</button></div>
      </form>
    </div>
    <div class="card"><p class="muted">Показани до 300 продукта. Общо в каталога: ${Number(total?.c ?? 0)}.</p>
    <div class="table-wrap">
    <table><thead><tr><th>Продукт</th><th>Култура</th><th>Цена</th><th>Статус</th><th>SKU</th><th></th></tr></thead><tbody>
      ${(results||[]).map((p)=>`<tr>
        <td><strong>${escapeHtml(p.name)}</strong><div class="muted">${escapeHtml(p.id)}</div></td>
        <td>${escapeHtml(p.crop||"")}</td>
        <td>${p.price_minor != null ? `${(Number(p.price_minor) / 100).toFixed(2)} €` : "—"}</td>
        <td><span class="pill">${escapeHtml(publicationLabel(p.publication_status))}</span></td>
        <td>${escapeHtml(p.sku||"")}</td>
        <td><a class="btn secondary" href="/admin/products/${encodeURIComponent(p.id)}">Редакция</a></td>
      </tr>`).join("")}
    </tbody></table></div></div>`;
  return { html: adminPage("Продукти — Семенце админ", body, user, session.csrf_token, url.pathname) };
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={(loaderData as {html:string}).html} />; }


