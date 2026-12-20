import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { addProduct } from "../../app/modules/catalogue/catalogue.server.ts";
import { recordStock, getStock } from "../../app/modules/catalogue/inventory.server.ts";
import { addToCart, ensureCart, loadCart } from "../../app/modules/commerce/cart.server.ts";
import { createOrder, expireReservations } from "../../app/modules/commerce/orders.server.ts";
import { setInventoryMode } from "../../app/modules/commerce/catalog.server.ts";

const closed = { allowDraft: false, devUnknownStockPurchasable: false };
const devOpen = { allowDraft: false, devUnknownStockPurchasable: true };
import { handleMyposNotify } from "../../app/modules/payments/notify.server.ts";

let state: string;
let db: D1Database;
let dispose: (() => Promise<void>) | undefined;

beforeAll(async () => {
  state = await mkdtemp(join(tmpdir(), "semence-commerce-"));
  execFileSync(process.execPath, [resolve("node_modules/wrangler/bin/wrangler.js"), "d1", "migrations", "apply",
    "semence-dev", "--local", "--persist-to", state], {
    encoding: "utf8", timeout: 25000, env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
  });
  const platform = await getPlatformProxy<{ DB: D1Database }>({
    configPath: resolve("wrangler.jsonc"), persist: { path: join(state, "v3") }, remoteBindings: false,
  });
  db = platform.env.DB;
  dispose = platform.dispose;
}, 60000);

afterAll(async () => {
  try { await dispose?.(); } finally { if (state) await rm(state, { recursive: true, force: true }); }
});

it("refuses cart adds when stock is unknown and accepts confirmed stock", async () => {
  const id = await addProduct(db, {
    name: "Commerce tomato", slug: "commerce-tomato", description: null, crop: "Домати", manufacturerKey: null, seoTitle: null, seoDescription: null,
  }, [{ sku: "COM-TOM-1", label: null, unit: "g", packMilli: 2000, priceMinor: 150, currency: "EUR", lowStockThreshold: 2 }]);
  await db.prepare("UPDATE catalogue_products SET publication_status = 'published' WHERE id = ?").bind(id).run();
  const request = new Request("https://semence.vasileva-silvena.workers.dev/cart");
  const cart = await ensureCart(db, request);
  await expect(addToCart(db, cart.id, "COM-TOM-1", 1, closed)).rejects.toThrow(/наличност/i);
  await recordStock(db, { sku: "COM-TOM-1", kind: "opening", quantity: 3, requestId: "com-open", actorRef: "test" });
  await addToCart(db, cart.id, "COM-TOM-1", 2, closed);
  const view = await loadCart(db, cart.id, closed);
  expect(view.subtotalMinor).toBe(300);
  expect(view.lines[0]?.quantity).toBe(2);
});

it("creates an order with server prices, reserves stock and rejects duplicate checkout ids", async () => {
  const cart = await ensureCart(db, new Request("https://example.test/cart"));
  await addToCart(db, cart.id, "COM-TOM-1", 1, closed);
  const env = { DB: db, SEMENCE_RUNTIME: "dev", COMMERCE_TEST_ADAPTERS: "true" } as Env;
  const input = {
    name: "Иван Иванов", email: "ivan@example.test", phone: "0888123456",
    deliveryMethod: "speedy_office" as const, paymentMethod: "dev_test" as const,
    invoiceRequested: false, legal: true, requestId: "checkout-1",
  };
  const order = await createOrder(db, env, cart.id, input, { ...closed, testAdapters: true });
  expect(order.total_minor).toBe(150);
  expect(await getStock(db, "COM-TOM-1")).toMatchObject({ reserved_units: 1, available_units: 2 });
  const again = await createOrder(db, env, cart.id, input, { ...closed, testAdapters: true });
  expect(again.id).toBe(order.id);
  await expect(createOrder(db, env, cart.id, { ...input, requestId: "checkout-2" }, { ...closed, testAdapters: true }))
    .rejects.toThrow(/празна|налич/i);
});

it("lets DEV unknown stock be purchased without writing inventory and honours inventory modes", async () => {
  const id = await addProduct(db, {
    name: "Commerce pepper", slug: "commerce-pepper", description: null, crop: "Пипер", manufacturerKey: null, seoTitle: null, seoDescription: null,
  }, [{ sku: "COM-PEP-1", label: null, unit: "g", packMilli: 1000, priceMinor: 180, currency: "EUR", lowStockThreshold: 2 }]);
  await db.prepare("UPDATE catalogue_products SET publication_status = 'published' WHERE id = ?").bind(id).run();
  const cart = await ensureCart(db, new Request("https://semence.vasileva-silvena.workers.dev/cart"));
  await expect(addToCart(db, cart.id, "COM-PEP-1", 1, closed)).rejects.toThrow(/наличност/i);
  await addToCart(db, cart.id, "COM-PEP-1", 1, devOpen);
  expect(await getStock(db, "COM-PEP-1")).toBeNull();
  const env = { DB: db, SEMENCE_RUNTIME: "dev", COMMERCE_TEST_ADAPTERS: "true" } as Env;
  const order = await createOrder(db, env, cart.id, {
    name: "Иван Иванов", email: "pepper@example.test", phone: "0888123456",
    deliveryMethod: "speedy_office", paymentMethod: "dev_test",
    invoiceRequested: false, legal: true, requestId: "checkout-pepper",
  }, { ...devOpen, testAdapters: true });
  expect(order.reservation_status).toBe("none");
  expect(await getStock(db, "COM-PEP-1")).toBeNull();
  expect(await db.prepare("SELECT count(*) AS total FROM inventory_movements WHERE sku = ?").bind("COM-PEP-1").first("total")).toBe(0);

  await setInventoryMode(db, "COM-PEP-1", "unavailable");
  const blocked = await ensureCart(db, new Request("https://semence.vasileva-silvena.workers.dev/cart"));
  await expect(addToCart(db, blocked.id, "COM-PEP-1", 1, devOpen)).rejects.toThrow(/наличен/i);
  await setInventoryMode(db, "COM-PEP-1", "untracked");
  await addToCart(db, blocked.id, "COM-PEP-1", 1, closed);
  expect(await getStock(db, "COM-PEP-1")).toBeNull();
});

it("does not mark an order paid from an unsigned myPOS notification", async () => {
  const order = await db.prepare("SELECT id, public_ref, payment_status FROM orders LIMIT 1").first<{ id: string; public_ref: string; payment_status: string }>();
  const body = new FormData();
  body.set("OrderID", order!.public_ref);
  body.set("Amount", "1.50");
  body.set("Currency", "EUR");
  body.set("Signature", "invalid");
  const response = await handleMyposNotify(new Request("https://semence.vasileva-silvena.workers.dev/pay/mypos/notify", { method: "POST", body }), {
    DB: db, SEMENCE_RUNTIME: "dev",
  } as Env);
  expect(response.status).toBe(400);
  expect(await db.prepare("SELECT payment_status FROM orders WHERE id = ?").bind(order!.id).first("payment_status")).toBe(order!.payment_status);
});

it("refuses a live delivery quote when Speedy credentials or weights are missing", async () => {
  const cart = await ensureCart(db, new Request("https://example.test/cart"));
  await addToCart(db, cart.id, "COM-TOM-1", 1, closed);
  const view = await loadCart(db, cart.id, closed);
  const { quoteDelivery } = await import("../../app/modules/commerce/orders.server.ts");
  await expect(quoteDelivery(db, { DB: db, SEMENCE_RUNTIME: "production" } as Env, view, {
    deliveryMethod: "speedy_office", officeId: "14", paymentMethod: "cod",
  }, false)).rejects.toThrow(/тегло|Speedy|опаковк/i);
});

it("expires unpaid reservations without treating unknown stock as available", async () => {
  await db.prepare("UPDATE inventory_reservations SET expires_at = '2000-01-01T00:00:00.000Z' WHERE status = 'held'").run();
  await expireReservations(db);
  expect((await getStock(db, "COM-TOM-1"))?.reserved_units).toBe(0);
});
