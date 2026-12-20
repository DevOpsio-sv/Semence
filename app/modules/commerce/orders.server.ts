import { recordStock, stockStatement } from "../catalogue/inventory.server";
import { getSellableVariant } from "./catalog.server";
import { quantityBlockReason, type PurchaseOptions } from "./availability";
import { loadCart, type CartView } from "./cart.server";
import { getSettings, settingValue } from "./settings.server";
import {
  calculateShipment,
  destinationServices,
  findSites,
  findStreets,
  pickCalculation,
  speedyConfig,
  validateAddress,
} from "../delivery/speedy.server";
import { resolveOfficeSelection } from "../delivery/shipments.server";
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
  street?: string;
  streetId?: string;
  streetNo?: string;
  paymentMethod: PaymentMethod;
  invoiceRequested: boolean;
  invoiceCompany?: string;
  invoiceEik?: string;
  invoiceVat?: string;
  invoiceAddress?: string;
  legal: boolean;
  requestId: string;
  acceptedDeliveryMinor?: number;
};

export const FREE_SPEEDY_SHIPPING_ABOVE_MINOR = 2500;

export function customerDeliveryMinor(subtotalMinor: number, speedyMinor: number) {
  return subtotalMinor > FREE_SPEEDY_SHIPPING_ABOVE_MINOR ? 0 : speedyMinor;
}

export type DeliveryQuote = {
  amountMinor: number;
  source: "speedy" | "dev_test";
  note: string | null;
  serviceId: string | null;
  weightG: number | null;
  officeName: string | null;
  siteId: string | null;
  siteName: string | null;
  pickupDate: string | null;
  deliveryDeadline: string | null;
};

function publicRef() {
  const n = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `SEM-${n}`;
}

function parcelWeightGrams(cart: CartView, overhead: string | null) {
  let contentGrams = 0;
  const missing: string[] = [];
  for (const line of cart.lines) {
    if (!line.shipping_weight_g || line.shipping_weight_g < 1) missing.push(line.product_name);
    else contentGrams += line.shipping_weight_g * line.quantity;
  }
  if (missing.length) {
    throw new Error(`Липсва потвърдено тегло за доставка: ${missing.join(", ")}.`);
  }
  if (!overhead || Number(overhead) < 1) throw new Error("Теглото на опаковката не е конфигурирано.");
  return contentGrams + Number(overhead);
}

export async function quoteDelivery(
  db: D1Database,
  env: Env,
  cart: CartView,
  input: Pick<CheckoutInput, "deliveryMethod" | "officeId" | "siteId" | "siteName" | "address" | "postcode" | "street" | "streetId" | "streetNo" | "paymentMethod">,
  testAdapters: boolean,
): Promise<DeliveryQuote> {
  const settings = await getSettings(db);
  if (testAdapters && env.SEMENCE_RUNTIME !== "production") {
    return {
      amountMinor: 0, source: "dev_test", note: "Изолирана тестова тарифа.",
      serviceId: null, weightG: null, officeName: null, siteId: input.siteId ?? null, siteName: input.siteName ?? null,
      pickupDate: null, deliveryDeadline: null,
    };
  }
  const weightG = parcelWeightGrams(cart, settingValue(settings, "packaging_overhead_g"));
  const speedy = speedyConfig(env);
  if (!speedy) throw new Error("Доставката със Speedy временно не е налична.");

  let recipient: Record<string, unknown>;
  let officeName: string | null = null;
  let siteId = input.siteId ?? null;
  let siteName = input.siteName ?? null;

  if (input.deliveryMethod === "speedy_office" || input.deliveryMethod === "speedy_locker") {
    const officeId = Number(input.officeId);
    if (!Number.isInteger(officeId) || officeId < 1) throw new Error("Избери офис или автомат на Speedy.");
    const office = await resolveOfficeSelection(env, officeId, input.deliveryMethod === "speedy_locker" ? "APT" : "OFFICE");
    officeName = office.name;
    siteId = office.siteId ? String(office.siteId) : siteId;
    recipient = { privatePerson: true, pickupOfficeId: office.id };
  } else {
    if (!input.siteName?.trim() && !input.siteId) throw new Error("Посочи населено място.");
    if (!siteId && input.siteName) {
      const sites = (await findSites(speedy, input.siteName.trim())).sites ?? [];
      const match = sites.find((site) => site.name.toLocaleLowerCase("bg-BG") === input.siteName!.trim().toLocaleLowerCase("bg-BG")) ?? sites[0];
      if (!match) throw new Error("Населеното място не е намерено в Speedy.");
      siteId = String(match.id);
      siteName = match.name;
    }
    let streetId = input.streetId ?? null;
    let streetName = input.street ?? null;
    if (!streetId && streetName && siteId) {
      const streets = (await findStreets(speedy, Number(siteId), streetName.trim())).streets ?? [];
      const match = streets.find((street) => street.name.toLocaleLowerCase("bg-BG") === streetName!.trim().toLocaleLowerCase("bg-BG")) ?? streets[0];
      if (match) {
        streetId = String(match.id);
        streetName = match.name;
      }
    }
    const address = {
      countryId: 100,
      siteId: Number(siteId),
      postCode: input.postcode,
      ...(streetId ? { streetId: Number(streetId) } : { streetName }),
      streetNo: input.streetNo,
      addressNote: input.address,
    };
    await validateAddress(speedy, address);
    recipient = { privatePerson: true, addressLocation: { siteId: Number(siteId) } };
  }

  const destination = await destinationServices(speedy, recipient);
  let serviceIds = (destination.services ?? []).map((service) => service.id).filter((id) => Number.isInteger(id));
  const preferred = env.SPEEDY_SERVICE_ID ? Number(env.SPEEDY_SERVICE_ID) : NaN;
  if (Number.isInteger(preferred) && serviceIds.includes(preferred)) serviceIds = [preferred];
  if (!serviceIds.length) throw new Error("Няма налична услуга на Speedy за тази дестинация.");

  let calc = await calculateShipment(speedy, {
    recipient,
    serviceIds,
    weightKg: weightG / 1000,
  });
  let chosen = pickCalculation(calc.calculations);
  const quotedShippingMinor = Math.round((chosen.price?.total ?? 0) * 100);
  const amountMinorPreview = customerDeliveryMinor(cart.subtotalMinor, quotedShippingMinor);
  if (input.paymentMethod === "cod") {
    calc = await calculateShipment(speedy, {
      recipient,
      serviceIds: [chosen.serviceId],
      weightKg: weightG / 1000,
      codAmount: (cart.subtotalMinor + amountMinorPreview) / 100,
    });
    chosen = pickCalculation(calc.calculations);
  }
  const currency = chosen.price?.currency;
  if (currency && currency !== "EUR") throw new Error("Speedy върна валута, различна от EUR.");
  const total = chosen.price!.total!;
  const speedyMinor = Math.round(total * 100);
  const amountMinor = customerDeliveryMinor(cart.subtotalMinor, speedyMinor);
  return {
    amountMinor,
    source: "speedy",
    note: cart.subtotalMinor > FREE_SPEEDY_SHIPPING_ABOVE_MINOR
      ? "Безплатна доставка със Спиди"
      : chosen.deliveryDeadline ? `Очакван срок: ${chosen.deliveryDeadline}` : null,
    serviceId: String(chosen.serviceId),
    weightG,
    officeName,
    siteId,
    siteName,
    pickupDate: chosen.pickupDate ?? null,
    deliveryDeadline: chosen.deliveryDeadline ?? null,
  };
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
  if (testAdapters && env.SEMENCE_RUNTIME !== "production") {
    methods.push({
      id: "dev_test",
      label: "Изолирано тестово плащане",
      available: true,
      note: "Само за локални автоматизирани тестове.",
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
  if (typeof input.acceptedDeliveryMinor === "number" && input.acceptedDeliveryMinor !== quote.amountMinor) {
    throw new Error("Цената за доставка се промени. Изчисли я отново преди потвърждение.");
  }
  const taxMinor = 0;
  const total = cart.subtotalMinor + quote.amountMinor + taxMinor;
  const orderId = crypto.randomUUID();
  const ref = publicRef();
  const accessToken = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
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
        reservation_status, legal_acknowledged, access_token, delivery_service_id, delivery_quote_at, delivery_weight_g,
        delivery_street, delivery_street_no
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EUR', ?, ?, ?, ?, ?, 'pending_confirmation', ?, 'unshipped', ?, 1, ?, ?, ?, ?, ?, ?)
    `).bind(
      orderId, ref, cartId, input.requestId, input.name.trim(), input.email.trim().toLowerCase(), input.phone.trim(),
      input.invoiceRequested ? 1 : 0, input.invoiceCompany ?? null, input.invoiceEik ?? null, input.invoiceVat ?? null, input.invoiceAddress ?? null,
      input.deliveryMethod, input.officeId ?? null, quote.officeName ?? input.officeName ?? null, quote.siteId ?? input.siteId ?? null, quote.siteName ?? input.siteName ?? null,
      input.address ?? null, input.postcode ?? null, input.paymentMethod, cart.subtotalMinor, quote.amountMinor,
      taxMinor, total, quote.source, input.paymentMethod === "cod" ? "unpaid" : "pending",
      tracksAny ? "held" : "none",
      accessToken, quote.serviceId, new Date().toISOString(), quote.weightG, input.street ?? null, input.streetNo ?? null,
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
  return { ...order!, access_token: accessToken };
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
