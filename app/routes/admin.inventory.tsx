import type { Route } from "./+types/admin.inventory";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage, escapeHtml as esc, inventoryModeLabel } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { redirect } from "react-router";
import { setInventoryMode, setInventoryModeBulk } from "../modules/commerce/catalog.server";

const modes = [["tracked", "Проследявана"], ["untracked", "Без складово проследяване"], ["unavailable", "Недостъпен за поръчка"]] as const;

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const where = ["1=1"];
  const bind: string[] = [];
  if (q) {
    where.push("(lower(p.name) LIKE ? OR lower(v.sku) LIKE ? OR lower(p.id) LIKE ?)");
    bind.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const { results } = await db.prepare(`
    SELECT v.sku, p.id as product_id, p.name, p.publication_status, COALESCE(v.inventory_mode, 'tracked') as inventory_mode,
      b.available_units, b.physical_units, b.reserved_units, b.version,
      CASE WHEN b.sku IS NULL THEN 1 ELSE 0 END as unknown_stock
    FROM catalogue_variants v
    JOIN catalogue_products p ON p.id=v.product_id
    LEFT JOIN inventory_balances b ON b.sku=v.sku
    WHERE ${where.join(" AND ")}
    ORDER BY unknown_stock DESC, b.available_units ASC, p.name ASC
    LIMIT 500
  `).bind(...bind).all<{sku:string;product_id:string;name:string;publication_status:string;inventory_mode:string;available_units:number|null;physical_units:number|null;reserved_units:number|null;version:number|null;unknown_stock:number}>();
  const msg = url.searchParams.get("saved") ? '<p class="ok">Запазено.</p>' : "";
  const err = url.searchParams.get("error") ? `<p class="error">${esc(url.searchParams.get("error"))}</p>` : "";
  const body = `
    <h1>Наличности</h1>${msg}${err}
    <div class="card">
      <p class="muted">Неизвестна наличност означава, че още няма складов запис. Това не е нула. Количеството се записва от страницата на продукта.</p>
      <form class="toolbar" method="get">
        <div><label>Търсене<input name="q" value="${esc(q)}" placeholder="продукт, SKU, ID"/></label></div>
        <div style="flex:0"><label>&nbsp;</label><button class="btn" type="submit">Филтър</button></div>
      </form>
    </div>
    <div class="card">
      <form method="post">
        <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <input type="hidden" name="intent" value="bulk"/>
        <div class="grid">
          <label>Режим за избраните / всички
            <select name="inventory_mode">
              ${modes.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
            </select>
          </label>
          <label>Обхват
            <select name="scope">
              <option value="selected">Само отметнатите SKU</option>
              <option value="all">Всички варианти</option>
            </select>
          </label>
        </div>
        <p><button class="btn" type="submit">Приложи групово</button></p>
        <div class="table-wrap">
        <table><thead><tr><th></th><th>Продукт</th><th>SKU</th><th>Режим</th><th>Наличност</th><th>Детайл</th><th></th></tr></thead><tbody>
          ${(results || []).map((r) => `<tr>
            <td><input type="checkbox" name="sku" value="${esc(r.sku)}"/></td>
            <td>${esc(r.name)}<div class="muted">${esc(r.product_id)}</div></td>
            <td>${esc(r.sku)}</td>
            <td>${esc(inventoryModeLabel(r.inventory_mode))}</td>
            <td>${r.unknown_stock ? '<span class="warn">Неизвестна</span>' : esc(r.available_units)}</td>
            <td>${r.unknown_stock ? "—" : `физически ${r.physical_units}, резервирани ${r.reserved_units}`}</td>
            <td><a class="btn secondary" href="/admin/products/${encodeURIComponent(r.product_id)}">Редакция</a></td>
          </tr>`).join("") || '<tr><td colspan="7" class="muted">Няма намерени варианти.</td></tr>'}
        </tbody></table>
        </div>
      </form>
    </div>`;
  return { html: adminPage("Наличности — Семенце админ", body, user, session.csrf_token, url.pathname) };
}

export async function action({ request, context }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  const intent = String(form.get("intent") || "");
  const mode = String(form.get("inventory_mode") || "") as "tracked" | "untracked" | "unavailable";
  const q = String(form.get("q") || "");
  const suffix = q ? `&q=${encodeURIComponent(q)}` : "";
  try {
    if (intent === "bulk") {
      const scope = String(form.get("scope") || "selected");
      const skus = form.getAll("sku").map((value) => String(value).trim().toUpperCase()).filter(Boolean);
      if (scope !== "all" && !skus.length) throw new Error("Избери поне един SKU.");
      const count = await setInventoryModeBulk(db, mode, scope === "all" ? undefined : skus);
      await audit(db, { actor: user, action: "inventory.mode.bulk", entityType: "inventory", entityId: "bulk", summary: `Групов режим ${mode} за ${count} SKU`, after: { mode, scope, count } });
      return redirect(`/admin/inventory?saved=1${suffix}`);
    }
    if (intent === "mode") {
      const sku = String(form.get("sku") || "").trim().toUpperCase();
      await setInventoryMode(db, sku, mode);
      await audit(db, { actor: user, action: "inventory.mode", entityType: "sku", entityId: sku, summary: `Режим на наличност ${mode} за ${sku}`, after: { sku, mode } });
      return redirect(`/admin/inventory?saved=1${suffix}`);
    }
    return redirect(`/admin/inventory?error=${encodeURIComponent("Неизвестно действие")}`);
  } catch (error) {
    return redirect(`/admin/inventory?error=${encodeURIComponent(error instanceof Error ? error.message : "Грешка")}`);
  }
}

export default function Page({ loaderData }: Route.ComponentProps) { return <AdminHtml html={(loaderData as { html: string }).html} />; }
