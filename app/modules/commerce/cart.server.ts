import { cartCookie } from "./cookies.server";
import { getSellableVariant } from "./catalog.server";
import { evaluatePurchase, quantityBlockReason, type PurchaseOptions, type SellableVariant } from "./availability";

export type CartLine = SellableVariant & {
  quantity: number;
  line_total_minor: number;
  tracks_stock: boolean;
  max_quantity: number;
};

export type CartView = {
  id: string;
  lines: CartLine[];
  itemCount: number;
  subtotalMinor: number;
  issues: string[];
};

function newId() {
  return [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function readCartId(request: Request) {
  const value = await cartCookie(request).parse(request.headers.get("Cookie"));
  return typeof value === "string" && value.length >= 16 ? value : null;
}

export async function ensureCart(db: D1Database, request: Request) {
  const existing = await readCartId(request);
  if (existing) {
    const row = await db.prepare("SELECT id FROM carts WHERE id = ?").bind(existing).first<{ id: string }>();
    if (row) return { id: row.id, setCookie: null as string | null };
  }
  const id = newId();
  await db.prepare("INSERT INTO carts (id) VALUES (?)").bind(id).run();
  return { id, setCookie: await cartCookie(request).serialize(id) };
}

export async function loadCart(db: D1Database, cartId: string, options: PurchaseOptions): Promise<CartView> {
  const { results } = await db.prepare("SELECT sku, quantity FROM cart_items WHERE cart_id = ? ORDER BY sku")
    .bind(cartId).all<{ sku: string; quantity: number }>();
  const lines: CartLine[] = [];
  const issues: string[] = [];
  for (const item of results ?? []) {
    const variant = await getSellableVariant(db, item.sku, { allowDraft: options.allowDraft });
    const decision = evaluatePurchase(variant, options);
    if (!variant || !decision.purchasable) {
      issues.push(`${item.sku}: ${decision.reason ?? "Продуктът вече не е наличен."}`);
      continue;
    }
    if (decision.tracksStock && decision.maxQuantity < item.quantity) {
      issues.push(`${variant.product_name}: налични са само ${decision.maxQuantity} бр.`);
    }
    lines.push({
      ...variant,
      quantity: item.quantity,
      line_total_minor: (variant.price_minor ?? 0) * item.quantity,
      tracks_stock: decision.tracksStock,
      max_quantity: decision.maxQuantity,
    });
  }
  return {
    id: cartId,
    lines,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotalMinor: lines.reduce((sum, line) => sum + line.line_total_minor, 0),
    issues,
  };
}

export async function addToCart(db: D1Database, cartId: string, sku: string, quantity: number, options: PurchaseOptions) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new Error("Невалидно количество.");
  const variant = await getSellableVariant(db, sku, { allowDraft: options.allowDraft });
  if (!variant) throw new Error("Продуктът не може да бъде добавен.");
  const current = await db.prepare("SELECT quantity FROM cart_items WHERE cart_id = ? AND sku = ?")
    .bind(cartId, variant.sku).first<number>("quantity") ?? 0;
  const next = current + quantity;
  const reason = quantityBlockReason(variant, next, options);
  if (reason) throw new Error(reason);
  await db.prepare(`
    INSERT INTO cart_items (cart_id, sku, quantity) VALUES (?, ?, ?)
    ON CONFLICT(cart_id, sku) DO UPDATE SET quantity = excluded.quantity
  `).bind(cartId, variant.sku, next).run();
  await db.prepare("UPDATE carts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(cartId).run();
}

export async function dropUnavailableCartItems(db: D1Database, cartId: string, options: PurchaseOptions) {
  const { results } = await db.prepare("SELECT sku FROM cart_items WHERE cart_id = ?")
    .bind(cartId).all<{ sku: string }>();
  for (const item of results ?? []) {
    const variant = await getSellableVariant(db, item.sku, { allowDraft: options.allowDraft });
    if (!evaluatePurchase(variant, options).purchasable) {
      await db.prepare("DELETE FROM cart_items WHERE cart_id = ? AND sku = ?").bind(cartId, item.sku).run();
    }
  }
}

export async function updateCartItem(db: D1Database, cartId: string, sku: string, quantity: number, options: PurchaseOptions) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) throw new Error("Невалидно количество.");
  if (quantity === 0) {
    await db.prepare("DELETE FROM cart_items WHERE cart_id = ? AND sku = ?").bind(cartId, sku.toUpperCase()).run();
    return;
  }
  const variant = await getSellableVariant(db, sku, { allowDraft: options.allowDraft });
  if (!variant) throw new Error("Продуктът не може да бъде обновен.");
  const reason = quantityBlockReason(variant, quantity, options);
  if (reason) throw new Error(reason);
  await db.prepare("UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND sku = ?")
    .bind(quantity, cartId, variant.sku).run();
}

export async function clearCart(db: D1Database, cartId: string) {
  await db.prepare("DELETE FROM cart_items WHERE cart_id = ?").bind(cartId).run();
}
