import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import {
  addCategory, addProduct, archiveProduct, changePrice, editCategory, editProduct, publishProduct,
  setLowStockThreshold, setProductCategories, setProductMedia,
} from "../../app/modules/catalogue/catalogue.server.ts";
import { applyOpeningSnapshot } from "../../app/modules/catalogue/import-openings.server.ts";
import { getStock, listLowStock, recordStock } from "../../app/modules/catalogue/inventory.server.ts";
import { syntheticFiles } from "../fixtures/catalogue-v1.ts";

let state: string;
let db: D1Database;
let dispose: (() => Promise<void>) | undefined;
let reapplied: string;

const syntheticProduct = {
  name: "Synthetic only", description: null, crop: null, manufacturerKey: null, seoTitle: null, seoDescription: null,
};

function addSynthetic(sku: string, slug: string) {
  return addProduct(db, { ...syntheticProduct, slug }, [{
    sku, label: null, unit: "seed", packMilli: 1000, priceMinor: 129, currency: "EUR", lowStockThreshold: null,
  }]);
}

beforeAll(async () => {
  state = await mkdtemp(join(tmpdir(), "semence-p02a-"));
  const args = [resolve("node_modules/wrangler/bin/wrangler.js"), "d1", "migrations", "apply",
    "semence-dev", "--local", "--persist-to", state];
  const apply = () => execFileSync(process.execPath, args, {
    encoding: "utf8", timeout: 25000,
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
  });
  apply();
  reapplied = apply();
  const platform = await getPlatformProxy<{ DB: D1Database }>({
    configPath: resolve("wrangler.jsonc"), persist: { path: join(state, "v3") }, remoteBindings: false,
  });
  db = platform.env.DB;
  dispose = platform.dispose;
}, 60000);

afterAll(async () => {
  try {
    await dispose?.();
  } finally {
    if (state) await rm(state, { recursive: true, force: true });
  }
});

it("reapplies the real Wrangler migration without re-running it or applying P00 probe tables", async () => {
  expect(reapplied).toContain("No migrations to apply");
  expect((await db.prepare("SELECT name FROM d1_migrations").all()).results).toContainEqual({ name: "0001_catalogue.sql" });
  expect(await db.prepare("SELECT name FROM sqlite_schema WHERE name LIKE 'probe_%'").first()).toBeNull();
  expect((await db.prepare("PRAGMA foreign_key_check").all()).results).toEqual([]);
});

it("applies an opening snapshot at most once under concurrent retries and preserves unknown data", async () => {
  const files = syntheticFiles();
  const attempts = await Promise.all([
    applyOpeningSnapshot(db, "synthetic-tests", files),
    applyOpeningSnapshot(db, "synthetic-tests", files),
  ]);
  expect(attempts.map(({ status }) => status).sort()).toEqual(["already-applied", "applied"]);
  const retry = await applyOpeningSnapshot(db, "synthetic-tests", files);
  expect(retry.status).toBe("already-applied");
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_variant_sources WHERE source_system = ?")
    .bind("synthetic-tests").first("total")).toBe(2);
  expect(await db.prepare("SELECT price_minor, currency, pack_quantity_milli FROM catalogue_variants WHERE sku = ?")
    .bind("SYNTH-001").first()).toEqual({ price_minor: 29, currency: "EUR", pack_quantity_milli: 125 });
  expect(await getStock(db, "SYNTH-001")).toMatchObject({ physical_units: 0, reserved_units: 0, available_units: 0 });
  expect(await getStock(db, "SYNTH-002")).toBeNull();
  const product = await db.prepare("SELECT publication_status FROM catalogue_products WHERE slug = 'synthetic-sample'").first();
  expect(product).toEqual({ publication_status: "draft" });
  expect(await db.prepare("SELECT count(*) AS total FROM inventory_movements WHERE sku = 'SYNTH-001'").first("total")).toBe(1);
  expect(await db.prepare("SELECT seeds_per_pack, plant_spacing_mm FROM catalogue_cultivation_profiles WHERE sku = 'SYNTH-002'").first())
    .toEqual({ seeds_per_pack: 5, plant_spacing_mm: null });
  const updated = { ...files, "catalogue-v1.csv": files["catalogue-v1.csv"]!.replace("0.29,EUR", "9.99,EUR") };
  await expect(applyOpeningSnapshot(db, "synthetic-tests", updated)).rejects.toThrow(/UNIQUE/);
  expect(await db.prepare("SELECT price_minor FROM catalogue_variants WHERE sku = 'SYNTH-001'").first("price_minor")).toBe(29);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_imports WHERE source_system = 'synthetic-tests'").first("total")).toBe(1);
});

it("leaves no receipt or catalogue rows when validation fails or a later D1 statement collides", async () => {
  const files = syntheticFiles();
  expect((await applyOpeningSnapshot(db, "invalid-source", {})).status).toBe("invalid");
  await addSynthetic("ROLLBACK-TAKEN", "rollback-existing");
  files["catalogue-v1.csv"] = files["catalogue-v1.csv"]!
    .replace("SYNTH-001", "ROLLBACK-NEW").replace("SYNTH-002", "ROLLBACK-TAKEN")
    .replaceAll("synthetic-sample", "rollback-new").replaceAll("synthetic-maker", "rollback-maker")
    .replaceAll("synthetic/samples", "rollback/samples");
  files["categories-v1.csv"] = files["categories-v1.csv"]!.replaceAll("synthetic", "rollback");
  delete files["cultivation-v1.csv"];
  delete files["redirects-v1.csv"];
  await expect(applyOpeningSnapshot(db, "rollback-source", files)).rejects.toThrow(/UNIQUE/);
  expect(await db.prepare("SELECT 1 FROM catalogue_imports WHERE source_system IN ('invalid-source', 'rollback-source')").first()).toBeNull();
  expect(await db.prepare("SELECT 1 FROM catalogue_products WHERE slug = 'rollback-new'").first()).toBeNull();
  expect(await getStock(db, "ROLLBACK-NEW")).toBeNull();
});

it("enforces case-normalized SKU identity, foreign keys, money, package and status constraints", async () => {
  const productId = await addSynthetic("CONSTRAINTS-001", "constraints-synthetic");
  await expect(addSynthetic("CONSTRAINTS-001", "duplicate-synthetic")).rejects.toThrow(/UNIQUE/);
  await expect(db.prepare("INSERT INTO catalogue_variants (sku, product_id) VALUES (?, ?)")
    .bind("constraints-001", productId).run()).rejects.toThrow(/UNIQUE|CHECK/);
  await expect(db.prepare("INSERT INTO catalogue_variants (sku, product_id) VALUES (?, ?)")
    .bind("ORPHAN-001", "nonexistent").run()).rejects.toThrow(/FOREIGN KEY/);
  await expect(db.prepare("UPDATE catalogue_variants SET price_minor = 1.25 WHERE sku = 'CONSTRAINTS-001'").run())
    .rejects.toThrow(/INTEGER/);
  for (const statement of [
    db.prepare("UPDATE catalogue_variants SET currency = NULL WHERE sku = 'CONSTRAINTS-001'"),
    db.prepare("UPDATE catalogue_variants SET pack_quantity_milli = 1500 WHERE sku = 'CONSTRAINTS-001'"),
    db.prepare("UPDATE catalogue_variants SET low_stock_threshold = -1 WHERE sku = 'CONSTRAINTS-001'"),
    db.prepare("UPDATE catalogue_products SET publication_status = 'public' WHERE id = ?").bind(productId),
    db.prepare("INSERT INTO catalogue_legacy_urls VALUES ('/unsafe', NULL, 301)"),
  ]) await expect(statement.run()).rejects.toThrow(/CHECK/);
});

it("keeps an auditable stock history, rejects stale corrections and rolls up low-stock status", async () => {
  const sku = "STOCK-001";
  await addSynthetic(sku, "stock-synthetic");
  await setLowStockThreshold(db, sku, 3);
  expect(await getStock(db, sku)).toBeNull();
  expect(await listLowStock(db)).not.toContainEqual(expect.objectContaining({ sku }));
  const entry = { sku, actorRef: "synthetic-operator" };
  await expect(recordStock(db, { ...entry, kind: "receipt", quantity: 1, requestId: "stock-before-opening" }))
    .rejects.toThrow(/opening state/);
  const opening = await recordStock(db, { ...entry, kind: "opening", quantity: 4, requestId: "stock-opening" });
  const receipt = { ...entry, kind: "receipt" as const, quantity: 3, requestId: "stock-receipt" };
  const concurrent = await Promise.all([recordStock(db, receipt), recordStock(db, receipt),
    recordStock(db, { ...receipt, requestId: "stock-other-receipt", quantity: 2 })]);
  expect(concurrent[0]?.id).toBe(concurrent[1]?.id);
  expect(await getStock(db, sku)).toMatchObject({ available_units: 9 });
  await expect(recordStock(db, { ...receipt, quantity: 9 })).rejects.toThrow(/different operation/);
  const correction = { ...entry, kind: "correction" as const, quantity: 2, requestId: "stock-correction", reason: "Synthetic recount" };
  await expect(recordStock(db, { ...correction, expectedVersion: opening!.id })).rejects.toThrow(/since count/);
  const balance = (await getStock(db, sku))!;
  await expect(recordStock(db, { ...correction, expectedVersion: balance.version, reason: " " })).rejects.toThrow(/reason/);
  const counted = await recordStock(db, { ...correction, expectedVersion: balance.version });
  expect(counted).toMatchObject({ physical_units: 2, reserved_units: 0, available_units: 2, reason: "Synthetic recount" });
  expect(await listLowStock(db)).toContainEqual(expect.objectContaining({ sku, available_units: 2 }));
  await expect(db.prepare("UPDATE inventory_movements SET physical_units = 40 WHERE id = ?").bind(counted!.id).run())
    .rejects.toThrow(/append-only/);
  await expect(db.prepare("DELETE FROM inventory_movements WHERE id = ?").bind(counted!.id).run()).rejects.toThrow(/append-only/);
  await expect(db.prepare(`
    INSERT INTO inventory_movements (sku, request_id, kind, quantity, actor_ref, physical_units, reserved_units)
    VALUES (?, 'bad-stock', 'receipt', 1, 'synthetic-operator', 3, 4)
  `).bind(sku).run()).rejects.toThrow(/CHECK/);
  await expect(db.prepare(`
    INSERT INTO inventory_movements (sku, request_id, kind, quantity, actor_ref, physical_units, reserved_units)
    VALUES (?, 'bad-ledger', 'receipt', 1, 'synthetic-operator', 10, 0)
  `).bind(sku).run()).rejects.toThrow(/invalid resulting stock/);
  expect(await getStock(db, sku)).toMatchObject({ available_units: 2 });
  expect(await db.prepare("SELECT count(*) FROM inventory_movements WHERE sku = ?").bind(sku).first("count(*)")).toBe(4);
});

it("supports future admin workflows without exposing a route", async () => {
  const sku = "ADMIN-001";
  const id = await addSynthetic(sku, "admin-synthetic");
  await expect(publishProduct(db, id)).rejects.toThrow(/requirements/);
  await addCategory(db, { slug: "admin-parent", name: "Synthetic parent", parent: null });
  await addCategory(db, { slug: "admin-child", name: "Synthetic child", parent: "admin-parent" });
  await expect(editCategory(db, { slug: "admin-parent", name: "Synthetic parent", parent: "admin-child" }))
    .rejects.toThrow(/category cycle/);
  await expect(db.prepare("INSERT INTO catalogue_categories VALUES ('cycle-a', 'A', 'cycle-b'), ('cycle-b', 'B', 'cycle-a')").run())
    .rejects.toThrow(/category cycle/);
  await setProductCategories(db, id, ["admin-child"]);
  await expect(setProductCategories(db, id, ["missing"])).rejects.toThrow(/FOREIGN KEY/);
  expect(await db.prepare("SELECT category_slug FROM catalogue_product_categories WHERE product_id = ?").bind(id).first("category_slug"))
    .toBe("admin-child");
  await setProductMedia(db, id, [{ url: "https://example.invalid/admin.webp", position: 0, altText: "Synthetic" }]);
  await changePrice(db, sku, 99, "EUR");
  await editProduct(db, id, { ...syntheticProduct, name: "Synthetic edited" });
  await recordStock(db, { sku, kind: "opening", quantity: 0, requestId: "admin-opening", actorRef: "synthetic-admin" });
  await publishProduct(db, id);
  expect(await db.prepare("SELECT name, publication_status FROM catalogue_products WHERE id = ?").bind(id).first())
    .toEqual({ name: "Synthetic edited", publication_status: "published" });
  await archiveProduct(db, id);
  expect(await db.prepare("SELECT publication_status FROM catalogue_products WHERE id = ?").bind(id).first("publication_status"))
    .toBe("archived");
  expect(await db.prepare("SELECT price_minor FROM catalogue_variants WHERE sku = ?").bind(sku).first("price_minor"))
    .toBe(99);
});
