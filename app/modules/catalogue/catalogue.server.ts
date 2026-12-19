import type { Category, Media, Product, Variant } from "./types.ts";
import { httpReference, nonnegativeInteger, packUnits, skuPattern, slugPattern } from "./values.ts";

export function productInsert(db: D1Database, id: string, product: Product) {
  if (!product.name.trim() || !slugPattern.test(product.slug)) throw new Error("Product requires a name and a valid slug.");
  return db.prepare(`
    INSERT INTO catalogue_products (id, slug, name, description, crop, manufacturer_key, seo_title, seo_description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(id, product.slug, product.name, product.description, product.crop,
    product.manufacturerKey, product.seoTitle, product.seoDescription);
}

export function variantInsert(db: D1Database, productId: string, variant: Variant) {
  if (!skuPattern.test(variant.sku) ||
    (variant.unit !== null && !packUnits.includes(variant.unit)) ||
    (variant.priceMinor !== null && !nonnegativeInteger(variant.priceMinor)) ||
    (variant.lowStockThreshold !== null && !nonnegativeInteger(variant.lowStockThreshold))) {
    throw new Error("Invalid variant SKU, package unit, price or stock threshold.");
  }
  return db.prepare(`
    INSERT INTO catalogue_variants
      (sku, product_id, label, pack_unit, pack_quantity_milli, price_minor, currency, low_stock_threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(variant.sku, productId, variant.label, variant.unit, variant.packMilli,
    variant.priceMinor, variant.currency, variant.lowStockThreshold);
}

export function categoryInsert(db: D1Database, category: Category) {
  if (!slugPattern.test(category.slug) || !category.name.trim()) throw new Error("Category requires a valid slug and name.");
  return db.prepare("INSERT INTO catalogue_categories (slug, name, parent_slug) VALUES (?, ?, ?)")
    .bind(category.slug, category.name, category.parent);
}

export function mediaInsert(db: D1Database, productId: string, media: Media) {
  const url = httpReference(media.url);
  if (!nonnegativeInteger(media.position) || media.position > 999 || !url || new URL(url).hash) {
    throw new Error("Image requires a valid position and HTTP(S) reference without a fragment.");
  }
  return db.prepare(`
    INSERT INTO catalogue_product_media (product_id, position, source_url, alt_text)
    VALUES (?, ?, ?, ?)
  `).bind(productId, media.position, url, media.altText);
}

async function updateOne(statement: D1PreparedStatement) {
  const result = await statement.first<{ id: string }>();
  if (!result) throw new Error("Catalogue record is missing or does not meet the requirements for this change.");
}

export async function addProduct(db: D1Database, product: Product, variants: readonly Variant[]) {
  if (!variants.length) throw new Error("Supply at least one variant.");
  const id = crypto.randomUUID();
  await db.batch([productInsert(db, id, product), ...variants.map((variant) => variantInsert(db, id, variant))]);
  return id;
}

export function editProduct(
  db: D1Database,
  productId: string,
  product: Omit<Product, "slug">,
) {
  if (!product.name.trim()) throw new Error("Product requires a name.");
  return updateOne(db.prepare(`
    UPDATE catalogue_products SET name = ?, description = ?, crop = ?, manufacturer_key = ?, seo_title = ?, seo_description = ?
    WHERE id = ? RETURNING id
  `).bind(product.name, product.description, product.crop, product.manufacturerKey,
    product.seoTitle, product.seoDescription, productId));
}

export function changePrice(db: D1Database, sku: string, priceMinor: number, currency: "EUR") {
  if (!nonnegativeInteger(priceMinor) || currency !== "EUR") throw new Error("Supply an exact nonnegative price in EUR minor units.");
  return updateOne(db.prepare("UPDATE catalogue_variants SET price_minor = ?, currency = ? WHERE sku = ? RETURNING sku AS id")
    .bind(priceMinor, currency, sku));
}

export function setLowStockThreshold(db: D1Database, sku: string, threshold: number | null) {
  if (threshold !== null && !nonnegativeInteger(threshold)) throw new Error("Stock threshold must be a nonnegative integer or unset.");
  return updateOne(db.prepare("UPDATE catalogue_variants SET low_stock_threshold = ? WHERE sku = ? RETURNING sku AS id")
    .bind(threshold, sku));
}

export async function addCategory(db: D1Database, category: Category) {
  await categoryInsert(db, category).run();
}

export function editCategory(db: D1Database, category: Category) {
  if (!category.name.trim()) throw new Error("Category requires a name.");
  return updateOne(db.prepare("UPDATE catalogue_categories SET name = ?, parent_slug = ? WHERE slug = ? RETURNING slug AS id")
    .bind(category.name, category.parent, category.slug));
}

export async function setProductCategories(db: D1Database, productId: string, slugs: readonly string[]) {
  if (!slugs.length) throw new Error("Select at least one category.");
  await db.batch([
    db.prepare("DELETE FROM catalogue_product_categories WHERE product_id = ?").bind(productId),
    ...[...new Set(slugs)].map((slug) => db.prepare(
      "INSERT INTO catalogue_product_categories (product_id, category_slug) VALUES (?, ?)",
    ).bind(productId, slug)),
  ]);
}

export async function setProductMedia(db: D1Database, productId: string, images: readonly Media[]) {
  if (!images.some(({ position, altText }) => position === 0 && altText?.trim())) {
    throw new Error("Select a primary image with alternative text.");
  }
  await db.batch([
    db.prepare("DELETE FROM catalogue_product_media WHERE product_id = ?").bind(productId),
    ...images.map((image) => mediaInsert(db, productId, image)),
  ]);
}

export function archiveProduct(db: D1Database, productId: string) {
  return updateOne(db.prepare("UPDATE catalogue_products SET publication_status = 'archived' WHERE id = ? RETURNING id")
    .bind(productId));
}

// Future admin callers must authenticate and record merchant content approval
// before invoking this data-completeness gate.
export function publishProduct(db: D1Database, productId: string) {
  return updateOne(db.prepare(`
    UPDATE catalogue_products SET publication_status = 'published'
    WHERE id = ?1
      AND EXISTS (SELECT 1 FROM catalogue_product_categories WHERE product_id = ?1)
      AND EXISTS (SELECT 1 FROM catalogue_product_media WHERE product_id = ?1 AND position = 0 AND alt_text IS NOT NULL)
      AND EXISTS (SELECT 1 FROM catalogue_variants WHERE product_id = ?1)
      AND NOT EXISTS (
        SELECT 1 FROM catalogue_variants v LEFT JOIN inventory_balances b ON b.sku = v.sku
        WHERE v.product_id = ?1 AND (v.price_minor IS NULL OR v.pack_quantity_milli IS NULL OR b.sku IS NULL)
      )
    RETURNING id
  `).bind(productId));
}
