import { evaluatePurchase, type PurchaseOptions, type SellableVariant } from "./availability";

export type { SellableVariant };

const variantSelect = `
  SELECT v.sku, v.sku_origin, v.product_id, p.name AS product_name, p.slug AS product_slug,
    p.publication_status, v.label, v.pack_unit, v.pack_quantity_milli, v.price_minor, v.shipping_weight_g,
    COALESCE(v.inventory_mode, 'tracked') AS inventory_mode,
    b.available_units, CASE WHEN b.sku IS NULL THEN 0 ELSE 1 END AS stock_known
  FROM catalogue_variants v
  JOIN catalogue_products p ON p.id = v.product_id
  LEFT JOIN inventory_balances b ON b.sku = v.sku
`;

export async function getSellableVariant(db: D1Database, sku: string, options: { allowDraft: boolean }) {
  const statuses = options.allowDraft ? "('draft', 'published')" : "('published')";
  return db.prepare(`${variantSelect}
    WHERE v.sku = ? AND p.publication_status IN ${statuses}
  `).bind(sku.toUpperCase()).first<SellableVariant>();
}

export async function variantsForProduct(db: D1Database, productId: string) {
  const { results } = await db.prepare(`${variantSelect}
    WHERE v.product_id = ?
    ORDER BY v.sku
  `).bind(productId).all<SellableVariant>();
  return results ?? [];
}

export async function attachCardAvailability<T extends { id: string }>(
  db: D1Database,
  products: T[],
  options: Pick<PurchaseOptions, "devUnknownStockPurchasable">,
) {
  if (!products.length) return products as Array<T & { availability_label: string; purchasable: boolean }>;
  const { results } = await db.prepare(`${variantSelect}
    WHERE v.product_id IN (${products.map(() => "?").join(",")})
    ORDER BY v.sku
  `).bind(...products.map((product) => product.id)).all<SellableVariant>();
  const byProduct = new Map<string, SellableVariant[]>();
  for (const row of results ?? []) {
    const list = byProduct.get(row.product_id) ?? [];
    list.push(row);
    byProduct.set(row.product_id, list);
  }
  return products.map((product) => {
    const variants = byProduct.get(product.id) ?? [];
    const ranked = variants.map((variant) => ({ variant, decision: evaluatePurchase(variant, options) }));
    const chosen = ranked.find((item) => item.decision.purchasable) ?? ranked[0];
    return {
      ...product,
      sku: chosen?.variant.sku,
      availability_label: chosen?.decision.label ?? "Не е наличен",
      purchasable: Boolean(chosen?.decision.purchasable),
      variant_count: variants.length,
    };
  });
}

export async function setInventoryMode(db: D1Database, sku: string, mode: SellableVariant["inventory_mode"]) {
  if (!["tracked", "untracked", "unavailable"].includes(mode)) throw new Error("Невалиден режим на наличност.");
  const updated = await db.prepare("UPDATE catalogue_variants SET inventory_mode = ? WHERE sku = ? RETURNING sku")
    .bind(mode, sku.toUpperCase()).first<{ sku: string }>();
  if (!updated) throw new Error("SKU не е намерен.");
}

export async function setInventoryModeBulk(db: D1Database, mode: SellableVariant["inventory_mode"], skus?: string[]) {
  if (!["tracked", "untracked", "unavailable"].includes(mode)) throw new Error("Невалиден режим на наличност.");
  if (skus?.length) {
    await db.batch(skus.map((sku) => db.prepare("UPDATE catalogue_variants SET inventory_mode = ? WHERE sku = ?").bind(mode, sku.toUpperCase())));
    return skus.length;
  }
  const result = await db.prepare("UPDATE catalogue_variants SET inventory_mode = ?").bind(mode).run();
  return result.meta.changes ?? 0;
}
