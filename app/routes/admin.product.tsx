import type { Route } from "./+types/admin.product";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage, escapeHtml as esc, publicationLabel } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { redirect } from "react-router";
import { recordStock, getStock } from "../modules/catalogue/inventory.server";
import { setInventoryMode } from "../modules/commerce/catalog.server";
import { searchKey } from "../modules/catalogue/public-data";

export function headers() { return htmlSecurityHeaders(); }

function moneyToMinor(value: string) {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new Error("Цената трябва да е в евро, например 4.50.");
  return Math.round(Number(normalized) * 100);
}

export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const id = params.id;
  type ProductRow = {
    id: string; name: string; slug: string; crop: string | null; description: string | null;
    seo_title: string | null; seo_description: string | null; publication_status: string;
    price_minor: number | null; pack_unit: string | null; pack_milli: number | null; source_product_id: number | null;
  };
  const product = await db.prepare(`SELECT p.*, r.price_minor, r.pack_unit, r.pack_milli, r.source_product_id
    FROM catalogue_products p LEFT JOIN catalogue_public_review r ON r.product_id=p.id WHERE p.id=?`).bind(id).first<ProductRow>();
  if (!product) throw new Response("Not found", { status: 404 });
  const publicPath = await db.prepare("SELECT path FROM catalogue_public_paths WHERE product_id=?").bind(id).first<{ path: string }>();
  const brands = await db.prepare(`SELECT b.id,b.name FROM catalogue_public_brands b JOIN catalogue_public_product_brands pb ON pb.brand_id=b.id WHERE pb.product_id=?`).bind(id).all<Record<string, unknown>>();
  const categories = await db.prepare(`SELECT c.slug,c.name FROM catalogue_categories c JOIN catalogue_product_categories pc ON pc.category_slug=c.slug WHERE pc.product_id=?`).bind(id).all<Record<string, unknown>>();
  const variants = await db.prepare(`SELECT v.*, s.low_stock_threshold as threshold_setting FROM catalogue_variants v LEFT JOIN catalogue_variant_stock_settings s ON s.sku=v.sku WHERE v.product_id=? ORDER BY v.sku`).bind(id).all<Record<string, unknown>>();
  const packaging = await db.prepare(`SELECT i.image_id, i.position, i.media_role, s.source_url, s.rights_status, s.width, s.height FROM catalogue_public_images i LEFT JOIN catalogue_public_media_sources s ON s.image_id=i.image_id WHERE i.product_id=? ORDER BY i.position`).bind(id).all<Record<string, unknown>>();
  const library = await db.prepare(`SELECT m.asset_key, m.media_role, m.match_reason, l.alt_text, l.label, l.provenance, l.attribution, l.licence, l.review_status, l.source_file
    FROM catalogue_public_product_media_map m JOIN catalogue_public_media_library l ON l.asset_key=m.asset_key WHERE m.product_id=? ORDER BY CASE m.media_role WHEN 'verified_cultivar' THEN 0 ELSE 1 END`).bind(id).all<Record<string, unknown>>();
  const balances: { sku: string; balance: { available_units: number; physical_units: number; reserved_units: number; version: number } | null }[] = [];
  for (const v of (variants.results || []) as Array<Record<string, unknown>>) {
    const sku = String(v.sku ?? "");
    balances.push({ sku, balance: await getStock(db, sku) });
  }
  const auditRows = await db.prepare(`SELECT created_at,actor_email,action,summary FROM admin_audit_log WHERE entity_type='product' AND entity_id=? ORDER BY id DESC LIMIT 15`).bind(id).all<Record<string, unknown>>();
  const url = new URL(request.url);
  const msg = url.searchParams.get("saved") ? '<p class="ok">Запазено.</p>' : "";
  const err = url.searchParams.get("error") ? `<p class="error">${esc(url.searchParams.get("error"))}</p>` : "";
  const firstVariant = ((variants.results || []) as Array<Record<string, unknown>>)[0];
  const priceMinor = firstVariant?.price_minor ?? product.price_minor;
  const body = `
    <p><a href="/admin/products">← Продукти</a>${publicPath?.path ? ` · <a href="${esc(publicPath.path)}/" target="_blank" rel="noreferrer">Виж в магазина</a>` : ""}</p>
    <h1>${esc(product.name)}</h1>
    <p class="muted"><span class="pill">${esc(publicationLabel(product.publication_status))}</span> · ID ${esc(product.id)}</p>
    ${msg}${err}
    <div class="grid">
      <div class="card"><h2>Основни данни</h2>
        <form method="post">
          <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
          <input type="hidden" name="intent" value="save-product"/>
          <label>Име<input name="name" value="${esc(product.name)}" required/></label>
          <label>Адрес (slug)<input name="slug" value="${esc(product.slug)}" required/></label>
          <label>Култура<input name="crop" value="${esc(product.crop)}"/></label>
          <label>Статус<select name="publication_status">
            ${[["draft", "Чернова"], ["published", "Публикуван"], ["archived", "Архивиран"]].map(([value, label]) => `<option value="${value}" ${product.publication_status === value ? "selected" : ""}>${label}</option>`).join("")}
          </select></label>
          <label>Описание<textarea name="description" rows="6">${esc(product.description)}</textarea></label>
          <label>SEO заглавие<input name="seo_title" value="${esc(product.seo_title)}"/></label>
          <label>SEO описание<textarea name="seo_description" rows="3">${esc(product.seo_description)}</textarea></label>
          <p><button class="btn" type="submit">Запази продукта</button></p>
        </form>
      </div>
      <div class="card"><h2>Цена и продажба</h2>
        <p><strong>Марки:</strong> ${(brands.results || []).map((b: Record<string, unknown>) => esc(b.name)).join(", ") || '<span class="muted">няма</span>'}</p>
        <p><strong>Категории:</strong> ${(categories.results || []).map((c: Record<string, unknown>) => esc(c.name)).join(", ") || '<span class="muted">няма</span>'}</p>
        ${((variants.results || []) as Array<Record<string, unknown>>).map((v) => {
          const sku = String(v.sku ?? "");
          const b = balances.find((x) => x.sku === sku)?.balance;
          const variantPrice = v.price_minor != null ? (Number(v.price_minor) / 100).toFixed(2) : (priceMinor != null ? (Number(priceMinor) / 100).toFixed(2) : "");
          return `
          <div style="border-top:1px solid #ece7da;padding-top:8px;margin-top:8px">
            <p><strong>SKU:</strong> ${esc(v.sku)} · <strong>Опаковка:</strong> ${esc(v.pack_quantity_milli != null ? Number(v.pack_quantity_milli) / 1000 : "")} ${esc(v.pack_unit || "")}</p>
            <p><strong>Наличност:</strong> ${b ? `${b.available_units} налични (физически ${b.physical_units}, резервирани ${b.reserved_units})` : '<span class="warn">Неизвестна — няма запис в складовия дневник</span>'}</p>
            <form method="post">
              <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
              <input type="hidden" name="intent" value="save-price"/>
              <input type="hidden" name="sku" value="${esc(sku)}"/>
              <label>Цена (EUR)<input name="price_eur" inputmode="decimal" value="${esc(variantPrice)}" required/></label>
              <button class="btn" type="submit">Запази цената</button>
            </form>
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
                  ${[["tracked", "Проследявана"], ["untracked", "Без складово проследяване"], ["unavailable", "Недостъпен за поръчка"]].map(([value, label]) => `<option value="${value}" ${String(v.inventory_mode || "tracked") === value ? "selected" : ""}>${label}</option>`).join("")}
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
                  ${!b ? '<option value="opening">Начален брой (първо преброяване)</option>' : ""}
                  <option value="receipt">Приемане / добавяне</option>
                  ${b ? '<option value="correction">Корекция след преброяване</option>' : ""}
                </select></label>
                <label>Количество<input name="quantity" type="number" min="0" step="1" required/></label>
                <label>Причина (за корекция)<input name="reason" /></label>
              </div>
              <input type="hidden" name="expected_version" value="${b?.version ?? ""}"/>
              <button class="btn secondary" type="submit">Запиши наличност</button>
            </form>
          </div>`;
        }).join("") || '<p class="muted">Няма вариант/SKU.</p>'}
      </div>
    </div>
    <div class="card"><h2>Снимки</h2>
      <h3>Основна/библиотечна снимка</h3>
      ${(library.results || []).length ? `<table><thead><tr><th>Файл</th><th>Роля</th><th>Етикет</th><th>Преглед/права</th></tr></thead><tbody>
        ${(library.results || []).map((m: Record<string, unknown>) => `<tr><td>${esc(m.asset_key)}<div class="muted">${esc(m.source_file || "")}</div></td><td>${esc(m.media_role)}</td><td>${esc(m.label || "")}</td>
        <td><div>${esc(m.review_status)}</div><div class="muted">${esc(m.attribution || "")}</div><div class="muted">${esc(m.licence || "")}</div></td></tr>`).join("")}
      </tbody></table>` : '<p class="muted">Няма библиотечна снимка. Показва се оригинална опаковка или резервна визия.</p>'}
      <h3>Оригинална опаковка</h3>
      ${(packaging.results || []).length ? `<table><thead><tr><th>ID</th><th>Позиция</th><th>Роля</th><th>Размер</th><th>Права</th></tr></thead><tbody>
        ${(packaging.results || []).map((im: Record<string, unknown>) => `<tr><td>${esc(im.image_id)}</td><td>${esc(im.position)}</td><td>${esc(im.media_role)}</td><td>${esc(im.width || "?")}×${esc(im.height || "?")}</td><td class="muted">${esc(im.rights_status || "")}</td></tr>`).join("")}
      </tbody></table>` : '<p class="warn">Няма оригинална опаковка.</p>'}
    </div>
    <div class="card"><h2>История</h2>
      ${(auditRows.results || []).length ? `<table><thead><tr><th>Време</th><th>Потребител</th><th>Действие</th></tr></thead><tbody>
        ${(auditRows.results || []).map((a: Record<string, unknown>) => `<tr><td>${esc(a.created_at)}</td><td>${esc(a.actor_email || "")}</td><td>${esc(a.summary)}</td></tr>`).join("")}
      </tbody></table>` : '<p class="muted">Няма записани действия за този продукт.</p>'}
    </div>`;
  return { html: adminPage(`Продукт ${product.name} — Семенце админ`, body, user, session.csrf_token, url.pathname) };
}

export async function action({ request, context, params }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  const id = String(params.id);
  const intent = String(form.get("intent"));
  try {
    if (intent === "save-product") {
      const before = await db.prepare("SELECT * FROM catalogue_products WHERE id=?").bind(id).first<Record<string, unknown>>();
      const name = String(form.get("name") || "").trim();
      const slug = String(form.get("slug") || "").trim();
      const crop = String(form.get("crop") || "").trim() || null;
      const status = String(form.get("publication_status") || "draft");
      const description = String(form.get("description") || "").trim() || null;
      const seoTitle = String(form.get("seo_title") || "").trim() || null;
      const seoDescription = String(form.get("seo_description") || "").trim() || null;
      if (!name || !slug) throw new Error("Име и slug са задължителни.");
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Slug може да съдържа само малки латински букви, цифри и тирета.");
      if (!["draft", "published", "archived"].includes(status)) throw new Error("Невалиден статус.");
      await db.prepare(`UPDATE catalogue_products SET name=?, slug=?, crop=?, publication_status=?, description=?, seo_title=?, seo_description=? WHERE id=?`)
        .bind(name, slug, crop, status, description, seoTitle, seoDescription, id).run();
      await db.prepare("UPDATE catalogue_public_review SET search_key=? WHERE product_id=?").bind(searchKey(`${name} ${crop ?? ""} ${slug}`), id).run();
      const after = await db.prepare("SELECT * FROM catalogue_products WHERE id=?").bind(id).first<Record<string, unknown>>();
      await audit(db, { actor: user, action: "product.update", entityType: "product", entityId: id, summary: `Обновен продукт ${name}`, before, after });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    if (intent === "save-price") {
      const sku = String(form.get("sku") || "").trim().toUpperCase();
      const priceMinor = moneyToMinor(String(form.get("price_eur") || ""));
      const variant = await db.prepare("SELECT sku, product_id FROM catalogue_variants WHERE sku=?").bind(sku).first<{ sku: string; product_id: string }>();
      if (!variant || variant.product_id !== id) throw new Error("SKU не е намерен.");
      await db.prepare("UPDATE catalogue_variants SET price_minor=?, currency='EUR' WHERE sku=?").bind(priceMinor, sku).run();
      await db.prepare("UPDATE catalogue_public_review SET price_minor=?, currency='EUR' WHERE product_id=?").bind(priceMinor, id).run();
      await audit(db, { actor: user, action: "variant.price", entityType: "sku", entityId: sku, summary: `Цена ${(priceMinor / 100).toFixed(2)} EUR за ${sku}`, after: { sku, priceMinor } });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    if (intent === "shipping-weight") {
      const sku = String(form.get("sku") || "").trim().toUpperCase();
      const grams = Number(form.get("shipping_weight_g"));
      if (!Number.isInteger(grams) || grams < 1) throw new Error("Невалидно тегло за доставка.");
      await db.prepare("UPDATE catalogue_variants SET shipping_weight_g = ? WHERE sku = ?").bind(grams, sku).run();
      await audit(db, { actor: user, action: "variant.weight", entityType: "sku", entityId: sku, summary: `Тегло за доставка ${grams} г за ${sku}` });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    if (intent === "inventory-mode") {
      const sku = String(form.get("sku") || "").trim().toUpperCase();
      const mode = String(form.get("inventory_mode") || "") as "tracked" | "untracked" | "unavailable";
      await setInventoryMode(db, sku, mode);
      await audit(db, { actor: user, action: "inventory.mode", entityType: "sku", entityId: sku, summary: `Режим на наличност ${mode} за ${sku}`, after: { sku, mode } });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    if (intent === "stock") {
      const sku = String(form.get("sku") || "").trim().toUpperCase();
      const kind = String(form.get("stock_kind") || "") as "opening" | "receipt" | "correction";
      const quantity = Number(form.get("quantity"));
      const reason = String(form.get("reason") || "").trim();
      const expectedVersion = Number(form.get("expected_version") || 0);
      const requestId = `admin:${user.id}:${Date.now()}:${crypto.randomUUID()}`;
      await recordStock(db, { sku, kind, quantity, requestId, actorRef: `admin:${user.email}`, ...(kind === "correction" ? { expectedVersion, reason } : {}) } as Parameters<typeof recordStock>[1]);
      await audit(db, { actor: user, action: "inventory.move", entityType: "sku", entityId: sku, summary: `Складово движение ${kind} за ${sku}: ${quantity}`, after: { sku, kind, quantity, reason } });
      return redirect(`/admin/products/${encodeURIComponent(id)}?saved=1`);
    }
    return redirect(`/admin/products/${encodeURIComponent(id)}?error=${encodeURIComponent("Неизвестно действие")}`);
  } catch (e: unknown) {
    return redirect(`/admin/products/${encodeURIComponent(id)}?error=${encodeURIComponent((e instanceof Error ? e.message : "Грешка") || "Грешка")}`);
  }
}

export default function AdminProduct({ loaderData }: Route.ComponentProps) {
  return <AdminHtml html={loaderData.html} />;
}
