export type SellableVariant = {
  sku: string;
  sku_origin: "merchant" | "source";
  product_id: string;
  product_name: string;
  product_slug: string;
  publication_status: string;
  label: string | null;
  pack_unit: string | null;
  pack_quantity_milli: number | null;
  price_minor: number | null;
  shipping_weight_g: number | null;
  available_units: number | null;
  stock_known: number;
};

export function contentWeightGrams(variant: Pick<SellableVariant, "pack_unit" | "pack_quantity_milli" | "shipping_weight_g">) {
  if (variant.shipping_weight_g && variant.shipping_weight_g > 0) return variant.shipping_weight_g;
  if (variant.pack_unit === "g" && variant.pack_quantity_milli) return Math.ceil(variant.pack_quantity_milli / 1000);
  if (variant.pack_unit === "kg" && variant.pack_quantity_milli) return variant.pack_quantity_milli;
  return null;
}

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

export function purchaseBlockReason(variant: SellableVariant | null) {
  if (!variant) return "Продуктът не е намерен.";
  if (variant.price_minor === null) return "Цената не е потвърдена.";
  if (!variant.stock_known) return "Наличността не е потвърдена. Продуктът не може да бъде поръчан.";
  if ((variant.available_units ?? 0) < 1) return "Продуктът е изчерпан.";
  return null;
}
