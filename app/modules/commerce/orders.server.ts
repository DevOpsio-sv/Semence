import { recordStock, stockStatement } from "../catalogue/inventory.server";
import { getSellableVariant } from "./catalog.server";
import { contentWeightGrams, quantityBlockReason, type PurchaseOptions } from "./availability";
import { loadCart, type CartView } from "./cart.server";
import { getSettings, settingValue } from "./settings.server";
import { calculateShipment, speedyConfig, SPEEDY_SERVICE_STANDARD } from "../delivery/speedy.server";
import { myposConfig } from "../payments/mypos.server";
import { queueNotification } from "../notifications/adapter.server";

export type DeliveryMethod = "speedy_office" | "speedy_locker" | "speedy_address";
export type PaymentMethod = "mypos_card" | "cod" | "dev_test";

export type CheckoutInput = {
  name: string;
  email: string;
  phone: string;
  deliveryMethod: DeliveryMethod;
  officeId?: string;
  officeName?: string;
  siteId?: string;
  siteName?: string;
  address?: string;
  postcode?: string;
  paymentMethod: PaymentMethod;
  invoiceRequested: boolean;
  invoiceCompany?: string;
  invoiceEik?: string;
  invoiceVat?: string;
  invoiceAddress?: string;
  legal: boolean;
  requestId: string;
};

function publicRef() {
  const n = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `SEM-${n}`;
}

export async function quoteDelivery(db: D1Database, env: Env, cart: CartView, input: Pick<CheckoutInput, "deliveryMethod" | "officeId" | "siteId" | "address" | "postcode" | "paymentMethod">, testAdapters: boolean) {
  const settings = await getSettings(db);
  const overhead = settingValue(settings, "packaging_overhead_g");
  let contentGrams = 0;
  for (const line of cart.lines) {
    const grams = contentWeightGrams(line);
    if (grams === null) {
      if (testAdapters) return { amountMinor: 0, source: "dev_test" as const, note: "Тестова доставка: липсва потвърдено тегло за реална тарифа на Speedy." };
      throw new Error("Липсва потвърдено тегло за част от продуктите. Доставката не може да бъде изчислена.");
    }
    contentGrams += grams * line.quantity;
  }
  if (!overhead) {
    if (testAdapters) return { amountMinor: 0, source: "dev_test" as const, note: "Тестова доставка: търговецът още не е задал тегло на опаковката." };
    throw new Error("Теглото на опаковката не е конфигурирано.");
  }
  const weightKg = (contentGrams + Number(overhead)) / 1000;
  const speedy = speedyConfig(env);
  if (!speedy) {
    if (testAdapters) return { amountMinor: 0, source: "dev_test" as const, note: "Тестова доставка: Speedy credentials are not configured." };
    throw new Error("Доставката със Speedy не е конфигурирана.");
  }
  const calc = await calculateShipment(speedy, {
    officeId: input.officeId ? Number(input.officeId) : undefined,
    siteId: input.siteId ? Number(input.siteId) : undefined,
    address: input.address,
    postcode: input.postcode,
    weightKg,
    serviceIds: [SPEEDY_SERVICE_STANDARD],
    codMinor: input.paymentMethod === "cod" ? cart.subtotalMinor : undefined,
  });
  const price = calc.calculations?.[0]?.price?.total;
  if (typeof price !== "number") throw new Error("Speedy не върна цена за доставка.");
  return { amountMinor: Math.round(price * 100), source: "speedy" as const, note: null as string | null };
}

export function paymentMethods(env: Env, settings: Awaited<ReturnType<typeof getSettings>>, testAdapters: boolean) {
  const methods: { id: PaymentMethod; label: string; available: boolean; note?: string }[] = [];
  const cardReady = Boolean(myposConfig(env)) && settingValue(settings, "card_payments_enabled") === "true";
  methods.push({
    id: "mypos_card",
    label: "Плащане с карта чрез myPOS",
    available: cardReady,
    note: cardReady ? undefined : "Картовите плащания ще бъдат активирани след конфигуриране на myPOS.",
  });
  const codReady = settingValue(settings, "cod_enabled") === "true" && Boolean(speedyConfig(env));
  methods.push({
    id: "cod",
    label: "Наложен платеж",
    available: codReady,
    note: codReady ? undefined : "Наложеният платеж изисква договор и настройки на Speedy.",
  });
  if (testAdapters) {
    methods.push({
      id: "dev_test",
      label: "DEV тестово плащане (не е реална транзакция)",
      available: true,
      note: "Използва се само в DEV среда. Не маркира реално плащане към myPOS.",
    });
  }
  return methods;
}

export async function createOrder(db: D1Database, env: Env, cartId: string, input: CheckoutInput, options: PurchaseOptions & { testAdapters: boolean }) {
  if (!input.legal) throw new Error("Необходимо е потвърждение на условията.");
  if (!input.requestId.trim()) throw new Error("Липсва идентификатор на заявката.");
  const existing = await db.prepare("SELECT * FROM orders WHERE checkout_request_id = ?").bind(input.requestId).first<Record<string, unknown>>();
  if (existing) return existing;

  const cart = await loadCart(db, cartId, options);
  if (!cart.lines.length) throw new Error("Количката е празна.");
  if (cart.issues.length) throw new Error(cart.issues[0]);

  for (const line of cart.lines) {
    const fresh = await getSellableVariant(db, line.sku, { allowDraft: options.allowDraft });
    if (!fresh) throw new Error("Продуктът вече не е наличен.");
    const reason = quantityBlockReason(fresh, line.quantity, options);
    if (reason) throw new Error(reason);
    if (fresh.price_minor !== line.price_minor) throw new Error("Цената на продукт се промени. Прегледай количката.");
  }

  const settings = await getSettings(db);
  const methods = paymentMethods(env, settings, options.testAdapters);
  const chosen = methods.find((method) => method.id === input.paymentMethod);
  if (!chosen?.available) throw new Error(chosen?.note ?? "Избраният начин на плащане не е наличен.");

  const quote = await quoteDelivery(db, env, cart, input, options.testAdapters);
  const taxMinor = 0;
  const total = cart.subtotalMinor + quote.amountMinor + taxMinor;
  const orderId = crypto.randomUUID();
  const ref = publicRef();
  const ttl = Number(settingValue(settings, "reservation_ttl_minutes") || "30");
  const expires = new Date(Date.now() + ttl * 60_000).toISOString();

  const tracksAny = cart.lines.some((line) => line.tracks_stock);
  const statements = [
    db.prepare(`
      INSERT INTO orders (
        id, public_ref, cart_id, checkout_request_id, customer_name, customer_email, customer_phone,
        invoice_requested, invoice_company, invoice_eik, invoice_vat, invoice_address,
        delivery_method, delivery_office_id, delivery_office_name, delivery_site_id, delivery_site_name,
        delivery_address, delivery_postcode, payment_method, currency, subtotal_minor, delivery_minor,
        tax_minor, total_minor, delivery_quote_source, order_status, payment_status, shipment_status,
        reservation_status, legal_acknowledged
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EUR', ?, ?, ?, ?, ?, 'pending_confirmation', ?, 'unshipped', ?, 1)
    `).bind(
      orderId, ref, cartId, input.requestId, input.name.trim(), input.email.trim().toLowerCase(), input.phone.trim(),
      input.invoiceRequested ? 1 : 0, input.invoiceCompany ?? null, input.invoiceEik ?? null, input.invoiceVat ?? null, input.invoiceAddress ?? null,
      input.deliveryMethod, input.officeId ?? null, input.officeName ?? null, input.siteId ?? null, input.siteName ?? null,
      input.address ?? null, input.postcode ?? null, input.paymentMethod, cart.subtotalMinor, quote.amountMinor,
      taxMinor, total, quote.source, input.paymentMethod === "cod" ? "unpaid" : "pending",
      tracksAny ? "held" : "none",
    ),
  ];

  for (const line of cart.lines) {
    statements.push(db.prepare(`
      INSERT INTO order_items (order_id, sku, product_id, product_name, variant_label, pack_unit, pack_quantity_milli, quantity, unit_price_minor, line_total_minor)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(orderId, line.sku, line.product_id, line.product_name, line.label, line.pack_unit, line.pack_quantity_milli, line.quantity, line.price_minor, line.line_total_minor));
    if (!line.tracks_stock) continue;
    statements.push(stockStatement(db, {
      sku: line.sku, kind: "reserve", quantity: line.quantity,
      requestId: `reserve:${orderId}:${line.sku}`, actorRef: `checkout:${ref}`,
    }));
    statements.push(db.prepare(`
      INSERT INTO inventory_reservations (id, order_id, sku, quantity, status, expires_at)
      VALUES (?, ?, ?, ?, 'held', ?)
    `).bind(crypto.randomUUID(), orderId, line.sku, line.quantity, expires));
  }

  statements.push(db.prepare(`
    INSERT INTO payment_transactions (id, order_id, provider, merchant_ref, amount_minor, currency, status)
    VALUES (?, ?, ?, ?, ?, 'EUR', ?)
  `).bind(
    crypto.randomUUID(), orderId, input.paymentMethod === "mypos_card" ? "mypos" : input.paymentMethod === "cod" ? "cod" : "dev_test",
    `${ref}-PAY`, total, input.paymentMethod === "cod" ? "created" : "pending",
  ));

  try {
    await db.batch(statements);
  } catch (error) {
    const raced = await db.prepare("SELECT * FROM orders WHERE checkout_request_id = ?").bind(input.requestId).first<Record<string, unknown>>();
    if (raced) return raced;
    throw error;
  }

  await db.prepare("DELETE FROM cart_items WHERE cart_id = ?").bind(cartId).run();
  const order = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<Record<string, unknown>>();
  await queueNotification(db, env, {
    orderId, kind: "order_confirmation", recipient: input.email.trim().toLowerCase(),
    subject: `Поръчка ${ref}`, text: `Поръчка ${ref} е приета.`, allowLive: false,
  });
  return order!;
}

export async function markPaid(db: D1Database, env: Env, orderId: string, providerRef: string, amountMinor: number, currency: string) {
  const order = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<{
    id: string; payment_status: string; total_minor: number; currency: string; public_ref: string; customer_email: string;
  }>();
  if (!order) throw new Error("Order not found");
  if (currency !== "EUR" || amountMinor !== order.total_minor) throw new Error("Payment amount mismatch");
  if (order.payment_status === "paid") return order;
  await db.batch([
    db.prepare("UPDATE orders SET payment_status = 'paid', order_status = 'confirmed', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND payment_status <> 'paid'").bind(orderId),
    db.prepare("UPDATE payment_transactions SET status = 'paid', provider_ref = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE order_id = ?").bind(providerRef, orderId),
  ]);
  await queueNotification(db, env, {
    orderId, kind: "payment_confirmation", recipient: order.customer_email,
    subject: `Плащане ${order.public_ref}`, text: `Плащането за ${order.public_ref} е потвърдено.`, allowLive: false,
  });
  return db.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
}

export async function consumeReservations(db: D1Database, orderId: string, actor: string) {
  const { results } = await db.prepare("SELECT sku, quantity FROM inventory_reservations WHERE order_id = ? AND status = 'held'").bind(orderId)
    .all<{ sku: string; quantity: number }>();
  if (!(results ?? []).length) return;
  for (const row of results ?? []) {
    await recordStock(db, { sku: row.sku, kind: "sale", quantity: row.quantity, requestId: `sale:${orderId}:${row.sku}`, actorRef: actor });
    await db.prepare("UPDATE inventory_reservations SET status = 'consumed' WHERE order_id = ? AND sku = ?").bind(orderId, row.sku).run();
  }
  await db.prepare("UPDATE orders SET reservation_status = 'consumed' WHERE id = ?").bind(orderId).run();
}

export async function releaseReservations(db: D1Database, orderId: string, actor: string, status: "released" | "expired") {
  const { results } = await db.prepare("SELECT sku, quantity FROM inventory_reservations WHERE order_id = ? AND status = 'held'").bind(orderId)
    .all<{ sku: string; quantity: number }>();
  if (!(results ?? []).length) return;
  for (const row of results ?? []) {
    await recordStock(db, { sku: row.sku, kind: "release", quantity: row.quantity, requestId: `${status}:${orderId}:${row.sku}`, actorRef: actor });
    await db.prepare("UPDATE inventory_reservations SET status = ? WHERE order_id = ? AND sku = ?").bind(status, orderId, row.sku).run();
  }
  await db.prepare("UPDATE orders SET reservation_status = ? WHERE id = ?").bind(status, orderId).run();
}

export async function expireReservations(db: D1Database) {
  const now = new Date().toISOString();
  const { results } = await db.prepare(`
    SELECT DISTINCT order_id FROM inventory_reservations WHERE status = 'held' AND expires_at < ?
  `).bind(now).all<{ order_id: string }>();
  for (const row of results ?? []) {
    const order = await db.prepare("SELECT payment_status FROM orders WHERE id = ?").bind(row.order_id).first<{ payment_status: string }>();
    if (order?.payment_status === "paid") continue;
    await releaseReservations(db, row.order_id, "system:expiry", "expired");
    await db.prepare("UPDATE orders SET order_status = 'cancelled', payment_status = CASE WHEN payment_status = 'pending' THEN 'cancelled' ELSE payment_status END WHERE id = ? AND payment_status <> 'paid'")
      .bind(row.order_id).run();
  }
}

export async function getOrderByRef(db: D1Database, ref: string) {
  return db.prepare("SELECT * FROM orders WHERE public_ref = ?").bind(ref).first<Record<string, unknown>>();
}

export async function getOrderItems(db: D1Database, orderId: string) {
  const { results } = await db.prepare("SELECT * FROM order_items WHERE order_id = ?").bind(orderId).all<Record<string, unknown>>();
  return results ?? [];
}
