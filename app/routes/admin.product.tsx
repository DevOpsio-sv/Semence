import type { Route } from "./+types/admin.product";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { redirect } from "react-router";
import { recordStock, getStock } from "../modules/catalogue/inventory.server";
import { setInventoryMode } from "../modules/commerce/catalog.server";

function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const id = params.id;
  type ProductRow={id:string;name:string;slug:string;crop:string|null;description:string|null;seo_title:string|null;seo_description:string|null;publication_status:string;price_minor:number|null;pack_unit:string|null;pack_milli:number|null;source_product_id:number|null};
  const product = await db.prepare(`SELECT p.*, r.price_minor, r.pack_unit, r.pack_milli, r.source_product_id
    FROM catalogue_products p LEFT JOIN catalogue_public_review r ON r.product_id=p.id WHERE p.id=?`).bind(id).first<ProductRow>();
  if (!product) throw new Response("Not found", { status: 404 });
  const brands = await db.prepare(`SELECT b.id,b.name FROM catalogue_public_brands b JOIN catalogue_public_product_brands pb ON pb.brand_id=b.id WHERE pb.product_id=?`).bind(id).all<Record<string, unknown>>();
  const categories = await db.prepare(`SELECT c.slug,c.name FROM catalogue_categories c JOIN catalogue_product_categories pc ON pc.category_slug=c.slug WHERE pc.product_id=?`).bind(id).all<Record<string, unknown>>();
  const variants = await db.prepare(`SELECT v.*, s.low_stock_threshold as threshold_setting FROM catalogue_variants v LEFT JOIN catalogue_variant_stock_settings s ON s.sku=v.sku WHERE v.product_id=? ORDER BY v.sku`).bind(id).all<Record<string, unknown>>();
  const packaging = await db.prepare(`SELECT i.image_id, i.position, i.media_role, s.source_url, s.rights_status, s.width, s.height FROM catalogue_public_images i LEFT JOIN catalogue_public_media_sources s ON s.image_id=i.image_id WHERE i.product_id=? ORDER BY i.position`).bind(id).all<Record<string, unknown>>();
  const library = await db.prepare(`SELECT m.asset_key, m.media_role, m.match_reason, l.alt_text, l.label, l.provenance, l.attribution, l.licence, l.review_status, l.source_file
    FROM catalogue_public_product_media_map m JOIN catalogue_public_media_library l ON l.asset_key=m.asset_key WHERE m.product_id=? ORDER BY CASE m.media_role WHEN 'verified_cultivar' THEN 0 ELSE 1 END`).bind(id).all<Record<string, unknown>>();
  const balances: { sku: string; balance: {available_units:number;physical_units:number;reserved_units:number;version:number}|null }[] = [];
  for (const v of (variants.results||[]) as Array<Record<string, unknown>>) {
    const sku = String(v.sku ?? '');
    const bal = await getStock(db, sku);
    balances.push({ sku, balance: bal });
  }
  const auditRows = await db.prepare(`SELECT created_at,actor_email,action,summary FROM admin_audit_log WHERE entity_type='product' AND entity_id=? ORDER BY id DESC LIMIT 15`).bind(id).all<Record<string, unknown>>();
  const msg = new URL(request.url).searchParams.get("saved") ? '<p style="color:#2f6b2f">Запазено.</p>' : '';
  const err = new URL(request.url).searchParams.get("error") ? `<p class="error">${esc(new URL(request.url).searchParams.get("error"))}</p>` : '';
  const body = `
    <p><a href="/admin/products">← Продукти</a></p>
    <h1>Редакция на продукт</h1>${msg}${err}
    <div class="grid">
      <div class="card"><h2>Основни данни</h2>
        <form method="post">
          <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
          <input type="hidden" name="intent" value="save-product"/>
          <label>Име<input name="name" value="${esc(product.name)}" required/></label>
          <label>Slug<input name="slug" value="${esc(product.slug)}" required/></label>
          <label>Култура<input name="crop" value="${esc(product.crop)}"/></label>
          <label>Статус<select name="publication_status">
            ${["draft","published","archived"].map(s=>`<option value="${s}" ${product.publication_status===s?"selected":""}>${s}</option>`).join("")}
          </select></label>
          <label>Описание<textarea name="description" rows="5">${esc(product.description)}</textarea></label>
          <label>SEO title<input name="seo_title" value="${esc(product.seo_title)}"/></label>
          <label>SEO description<textarea name="seo_description" rows="3">${esc(product.seo_description)}</textarea></label>
          <p class="muted">ID: ${esc(product.id)} | Source: ${esc(product.source_product_id)}</p>
          <button class="btn" type="submit">Запази</button>
        </form>
      </div>
      <div class="card"><h2>Търговски данни</h2>
        <p><strong>Марки:</strong> ${(brands.results||[]).map((b:Record<string,unknown>)=>esc(b.name)).join(", ") || '<span class="muted">няма</span>'}</p>
        <p><strong>Категории:</strong> ${(categories.results||[]).map((c:Record<string,unknown>)=>esc(c.name)).join(", ") || '<span class="muted">няма</span>'}</p>
        ${((variants.results||[]) as Array<Record<string,unknown>>).map((v)=>{ const sku=String(v.sku ?? ''); const b=balances.find(x=>x.sku===sku)?.balance; return `
          <div style="border-top:1px solid #ece7da;padding-top:8px;margin-top:8px">
            <p><strong>SKU:</strong> ${esc(v.sku)} | <strong>Цена:</strong> ${v.price_minor!=null?(Number(v.price_minor)/100).toFixed(2)+" EUR":"—"} | <strong>Опаковка:</strong> ${esc(v.pack_milli!=null?(Number(v.pack_milli)/1000):"")} ${esc(v.pack_unit||"")}</p>
            <p><strong>Наличност:</strong> ${b ? `${b.available_units} налични (физически ${b.physical_units}, резервирани ${b.reserved_units}, версия ${b.version})` : '<span class="warn">Неизвестна — няма запис в складовия дневник</span>'}</p>
            <p><strong>Режим:</strong> ${esc(v.inventory_mode || "tracked")}</p>
            <p><strong>Тегло за доставка:</strong> ${v.shipping_weight_g ? `${esc(v.shipping_weight_g)} г` : '<span class="warn">Не е зададено</span>'}</p>
            <form method="post" style="margin-top:8px">
              <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
              <input type="hidden" name="intent" value="shipping-weight"/>
              <input type="hidden" name="sku" value="${esc(sku)}"/>
              <label>Тегло за доставка (грамове)<input name="shipping_weight_g" type="number" min="1" step="1" value="${esc(v.shipping_weight_g || "")}" required/></label>
              <button class="btn secondary" type="submit">Запази теглото</button>
            </form>
            <form method="post" style="margin-top:8px">
              <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
              <input type="hidden" name="intent" value="inventory-mode"/>
              <input type="hidden" name="sku" value="${esc(sku)}"/>
              <label>Режим на наличност
                <select name="inventory_mode">
                  ${[["tracked","Проследявана"],["untracked","Без складово проследяване"],["unavailable","Недостъпен за поръчка"]].map(([value,label])=>`<option value="${value}" ${String(v.inventory_mode||"tracked")===value?"selected":""}>${label}</option>`).join("")}
                </select>
              </label>
              <button class="btn secondary" type="submit">Запази режима</button>
            </form>
            <form method="post" style="margin-top:8px">
              <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
              <input type="hidden" name="intent" value="stock"/>
              <input type="hidden" name="sku" value="${esc(sku)}"/>
              <div class="grid">
                <label>Действие<select name="stock_kind">
                  ${!b ? '<option value="opening">Начален брой (първо преброяване)</option>' : ''}
                  <option value="receipt">Приемане / добавяне</option>
                  ${b ? '<option value="correction">Корекция след преброяване</option>' : ''}
                </select></label>
                <label>Количество<input name="quantity" type="number" min="0" step="1" required/></label>
                <label>Причина (за корекция)<input name="reason" /></label>
              </div>
              <input type="hidden" name="expected_version" value="${b?.version ?? ""}"/>
              <button class="btn secondary" type="submit">Запиши наличност</button>
            </form>
          </div>`; }).join("") || '<p class="muted">Няма вариант/SKU.</p>'}
      </div>
    </div>
    <div class="card"><h2>Снимки</h2>
      <h3>Основна/библиотечна снимка</h3>
      ${(library.results||[]).length ? `<table><thead><tr><th>Asset</th><th>Роля</th><th>Етикет</th><th>Преглед/права</th></tr></thead><tbody>
        ${(library.results||[]).map((m:Record<string,unknown>)=>`<tr><td>${esc(m.asset_key)}<div class="muted">${esc(m.source_file||"")}</div></td><td>${esc(m.media_role)}</td><td>${esc(m.label||"")}</td>
        <td><div>${esc(m.review_status)}</div><div class="muted">${esc(m.attribution||"")}</div><div class="muted">${esc(m.licence||"")}</div><details><summary>Произход</summary><div class="muted">${esc(m.provenance)}</div><div class="muted">Причина: ${esc(m.match_reason)}</div></details></td></tr>`).join("")}
      </tbody></table>` : '<p class="muted">Няма библиотечна снимка. Показва се оригинална опаковка или fallback.</p>'}
      <h3>Оригинална опаковка (запазена)</h3>
      ${(packaging.results||[]).length ? `<table><thead><tr><th>ID</th><th>Позиция</th><th>Роля</th><th>Размер</th><th>Права</th></tr></thead><tbody>
        ${(packaging.results||[]).map((im:Record<string,unknown>)=>`<tr><td>${im.image_id}</td><td>${im.position}</td><td>${esc(im.media_role)}</td><td>${im.width||"?"}×${im.height||"?"}</td><td class="muted">${esc(im.rights_status||"")}<div>${esc(im.source_url||"")}</div></td></tr>`).join("")}
      </tbody></table>` : '<p class="warn">Няма оригинална опаковка.</p>'}
      <p class="muted">P03 снимковата секция запазва съществуващите снимки и произход. Качване/замяна чрез файлов pipeline може да се добави в следващ итеративен pass (локално, без remote).</p>
    </div>
    <div class="card"><h2>История</h2>
      ${(auditRows.results||[]).length ? `<table><thead><tr><th>Време</th><th>Потребител</th><th>Действие</th></tr></thead><tbody>
        ${(auditRows.results||[]).map((a:Record<string,unknown>)=>`<tr><td>${esc(a.created_at)}</td><td>${esc(a.actor_email||"")}</td><td>${esc(a.summary)}</td></tr>`).join("")}
      </tbody></table>` : '<p class="muted">Няма записани действия за този продукт.</p>'}
    </div>`;
  return new Response(adminPage(`Продукт ${product.name} — Семенце админ`, body, user), { headers: {"Content-Type":"text/html; charset=utf-8", ...htmlSecurityHeaders()} });
}

export async function action({ request, context, params }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  const id = String(params.id);
  const intent = String(form.get("intent"));
  try {
    if (intent === "save-product") {
      const before = await db.prepare("SELECT * FROM catalogue_products WHERE id=?").bind(id).first<Record<string, unknown>>();
      const name = String(form.get("name")||"").trim();
      const slug = String(form.get("slug")||"").trim();
      const crop = String(form.get("crop")||"").trim() || null;
      const status = String(form.get("publication_status")||"draft");
      const description = String(form.get("description")||"").trim() || null;
      const seoTitle = String(form.get("seo_title")||"").trim() || null;
      const seoDescription = String(form.get("seo_description")||"").trim() || null;
      if (!name || !slug) throw new Error("Име и slug са задължителни.");
      if (!["draft","published","archived"].includes(status)) throw new Error("Невалиден статус.");
      await db.prepare(`UPDATE catalogue_products SET name=?, slug=?, crop=?, publication_status=?, description=?, seo_title=?, seo_description=? WHERE id=?`)
        .bind(name, slug, crop, status, description, seoTitle, seoDescription, id).run();
      const after = await db.prepare("SELECT * FROM catalogue_products WHERE id=?").bind(id).first<Record<string, unknown>>();
      await audit(db, { actor: user, action: "product.update", entityType: "product", entityId: id, summary: `Обновен продукт ${name}`, before, after });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    if (intent === "shipping-weight") {
      const sku = String(form.get("sku")||"").trim().toUpperCase();
      const grams = Number(form.get("shipping_weight_g"));
      if (!Number.isInteger(grams) || grams < 1) throw new Error("Невалидно тегло за доставка.");
      await db.prepare("UPDATE catalogue_variants SET shipping_weight_g = ? WHERE sku = ?").bind(grams, sku).run();
      await audit(db, { actor: user, action: "variant.weight", entityType: "sku", entityId: sku, summary: `Тегло за доставка ${grams} г за ${sku}` });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    if (intent === "inventory-mode") {
      const sku = String(form.get("sku")||"").trim().toUpperCase();
      const mode = String(form.get("inventory_mode")||"") as "tracked"|"untracked"|"unavailable";
      await setInventoryMode(db, sku, mode);
      await audit(db, { actor: user, action: "inventory.mode", entityType: "sku", entityId: sku, summary: `Режим на наличност ${mode} за ${sku}`, after: { sku, mode } });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    if (intent === "stock") {
      const sku = String(form.get("sku")||"").trim().toUpperCase();
      const kind = String(form.get("stock_kind")||"") as "opening"|"receipt"|"correction";
      const quantity = Number(form.get("quantity"));
      const reason = String(form.get("reason")||"").trim();
      const expectedVersion = Number(form.get("expected_version")||0);
      const requestId = `admin:${user.id}:${Date.now()}:${crypto.randomUUID()}`;
      await recordStock(db, { sku, kind, quantity, requestId, actorRef: `admin:${user.email}`, ...(kind === "correction" ? { expectedVersion, reason } : {}) } as Parameters<typeof recordStock>[1]);
      await audit(db, { actor: user, action: "inventory.move", entityType: "sku", entityId: sku, summary: `Складово движение ${kind} за ${sku}: ${quantity}`, after: { sku, kind, quantity, reason } });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    return redirect(`/admin/products/${encodeURIComponent(id)}?error=${encodeURIComponent("Неизвестно действие")}`);
  } catch (e: unknown) {
    return redirect(`/admin/products/${encodeURIComponent(id)}?error=${encodeURIComponent((e instanceof Error ? e.message : '??????') || "Грешка")}`);
  }
}
export default function AdminProduct({ loaderData }: Route.ComponentProps){ return <AdminHtml html={(loaderData as {html:string}).html} />; }

