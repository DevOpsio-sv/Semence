import { nonnegativeInteger, skuPattern } from "./values.ts";

export type StockKind = "opening" | "receipt" | "correction" | "reserve" | "release" | "sale" | "return";

type StockEntry = {
  sku: string;
  quantity: number;
  requestId: string;
  actorRef: string;
} & (
  { kind: "opening" | "receipt" | "reserve" | "release" | "sale" | "return" } |
  { kind: "correction"; expectedVersion: number; reason: string }
);

export type StockMovement = {
  id: number; sku: string; kind: StockKind; quantity: number;
  expected_previous_id: number | null; reason: string | null; actor_ref: string;
  physical_units: number; reserved_units: number; available_units: number;
};

function validateEntry(entry: StockEntry) {
  if (!skuPattern.test(entry.sku) || !entry.requestId.trim() || !entry.actorRef.trim()) {
    throw new Error("Stock operation requires a canonical SKU, request ID and actor.");
  }
  if (!nonnegativeInteger(entry.quantity) || (entry.kind !== "opening" && entry.kind !== "correction" && entry.quantity === 0)) {
    throw new Error("Stock quantity is invalid.");
  }
  if (entry.kind === "correction" && (!entry.reason.trim() || !nonnegativeInteger(entry.expectedVersion) || entry.expectedVersion === 0)) {
    throw new Error("Stock correction requires a reason and the counted balance version.");
  }
}

export function stockStatement(db: D1Database, entry: StockEntry) {
  validateEntry(entry);
  return db.prepare(`
    INSERT INTO inventory_movements
      (sku, request_id, kind, quantity, expected_previous_id, reason, actor_ref, physical_units, reserved_units)
    VALUES (
      ?1, ?2, ?3, ?4, ?5, ?6, ?7,
      CASE ?3
        WHEN 'opening' THEN ?4
        WHEN 'receipt' THEN ?4 + COALESCE((SELECT physical_units FROM inventory_balances WHERE sku = ?1), 0)
        WHEN 'correction' THEN ?4
        WHEN 'reserve' THEN COALESCE((SELECT physical_units FROM inventory_balances WHERE sku = ?1), 0)
        WHEN 'release' THEN COALESCE((SELECT physical_units FROM inventory_balances WHERE sku = ?1), 0)
        WHEN 'sale' THEN COALESCE((SELECT physical_units FROM inventory_balances WHERE sku = ?1), 0) - ?4
        WHEN 'return' THEN ?4 + COALESCE((SELECT physical_units FROM inventory_balances WHERE sku = ?1), 0)
      END,
      CASE ?3
        WHEN 'opening' THEN 0
        WHEN 'receipt' THEN COALESCE((SELECT reserved_units FROM inventory_balances WHERE sku = ?1), 0)
        WHEN 'correction' THEN COALESCE((SELECT reserved_units FROM inventory_balances WHERE sku = ?1), 0)
        WHEN 'reserve' THEN ?4 + COALESCE((SELECT reserved_units FROM inventory_balances WHERE sku = ?1), 0)
        WHEN 'release' THEN COALESCE((SELECT reserved_units FROM inventory_balances WHERE sku = ?1), 0) - ?4
        WHEN 'sale' THEN COALESCE((SELECT reserved_units FROM inventory_balances WHERE sku = ?1), 0) - ?4
        WHEN 'return' THEN COALESCE((SELECT reserved_units FROM inventory_balances WHERE sku = ?1), 0)
      END
    )
    RETURNING *
  `).bind(entry.sku, entry.requestId, entry.kind, entry.quantity,
    entry.kind === "correction" ? entry.expectedVersion : null,
    entry.kind === "correction" ? entry.reason : null, entry.actorRef);
}

export async function recordStock(db: D1Database, entry: StockEntry) {
  const statement = stockStatement(db, entry);
  try {
    return await statement.first<StockMovement>();
  } catch (error) {
    const previous = await db.prepare("SELECT * FROM inventory_movements WHERE request_id = ?")
      .bind(entry.requestId).first<StockMovement>();
    if (!previous) throw error;
    if (previous.sku !== entry.sku || previous.kind !== entry.kind || previous.quantity !== entry.quantity ||
      previous.actor_ref !== entry.actorRef ||
      (entry.kind === "correction" &&
        (previous.expected_previous_id !== entry.expectedVersion || previous.reason !== entry.reason))) {
      throw new Error("Stock request ID was already used with a different operation.", { cause: error });
    }
    return previous;
  }
}

export function getStock(db: D1Database, sku: string) {
  return db.prepare("SELECT * FROM inventory_balances WHERE sku = ?").bind(sku).first<{
    sku: string; version: number; physical_units: number; reserved_units: number; available_units: number;
  }>();
}

export async function listLowStock(db: D1Database) {
  const { results } = await db.prepare(`
    SELECT v.sku, p.name, b.available_units, COALESCE(s.low_stock_threshold, v.low_stock_threshold, 5) AS low_stock_threshold
    FROM catalogue_variants v JOIN catalogue_products p ON p.id = v.product_id
    JOIN inventory_balances b ON b.sku = v.sku
    LEFT JOIN catalogue_variant_stock_settings s ON s.sku = v.sku
    WHERE p.publication_status <> 'archived'
      AND b.available_units <= COALESCE(s.low_stock_threshold, v.low_stock_threshold, 5)
    ORDER BY b.available_units, v.sku
  `).all<{ sku: string; name: string; available_units: number; low_stock_threshold: number }>();
  return results;
}
