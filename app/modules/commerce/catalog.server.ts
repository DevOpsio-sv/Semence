import type { SellableVariant } from "./availability";

export type { SellableVariant };

export async function getSellableVariant(db: D1Database, sku: string, options: { allowDraft: boolean }) {
  const statuses = options.allowDraft ? "('draft', 'published')" : "('published')";
  return db.prepare(`
    SELECT v.sku, v.sku_origin, v.product_id, p.name AS product_name, p.slug AS product_slug,
      p.publication_status, v.label, v.pack_unit, v.pack_quantity_milli, v.price_minor, v.shipping_weight_g,
      b.available_units, CASE WHEN b.sku IS NULL THEN 0 ELSE 1 END AS stock_known
    FROM catalogue_variants v
    JOIN catalogue_products p ON p.id = v.product_id
    LEFT JOIN inventory_balances b ON b.sku = v.sku
    WHERE v.sku = ? AND p.publication_status IN ${statuses}
  `).bind(sku.toUpperCase()).first<SellableVariant>();
}

export async function variantsForProduct(db: D1Database, productId: string) {
  const { results } = await db.prepare(`
    SELECT v.sku, v.sku_origin, v.product_id, p.name AS product_name, p.slug AS product_slug,
      p.publication_status, v.label, v.pack_unit, v.pack_quantity_milli, v.price_minor, v.shipping_weight_g,
      b.available_units, CASE WHEN b.sku IS NULL THEN 0 ELSE 1 END AS stock_known
    FROM catalogue_variants v
    JOIN catalogue_products p ON p.id = v.product_id
    LEFT JOIN inventory_balances b ON b.sku = v.sku
    WHERE v.product_id = ?
    ORDER BY v.sku
  `).bind(productId).all<SellableVariant>();
  return results ?? [];
}
