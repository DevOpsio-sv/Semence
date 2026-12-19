import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { reconcile } from "../../scripts/public-snapshot.ts";

const archive = resolve("docs/SEMENCE_P02_PUBLIC_CATALOGUE");
let snapshot: Awaited<ReturnType<typeof reconcile>>;
const cleanups: string[] = [];

beforeAll(async () => {
  snapshot = await reconcile(archive);
}, 30000);

afterAll(async () => {
  for (const path of cleanups) await rm(path, { recursive: true, force: true });
});

describe("SEM-P02B public catalogue reconciliation", () => {
  it("accounts for every source record with no blocked or missing rows", () => {
    const { report, products, categories, brands } = snapshot;
    expect(report.errors).toEqual([]);
    expect(report.accepted).toBe(173);
    expect(report.blocked).toBe(0);
    expect(report.activationBlocked).toBe(173);
    expect(report.expected).toEqual({
      products: 173, categories: 17, brands: 7, images: 340, packages: 163, candidates: 43, merchantSkus: 9,
    });
    expect(report.actual).toEqual(report.expected);
    expect(products).toHaveLength(173);
    expect(categories).toHaveLength(17);
    expect(brands).toHaveLength(7);
    expect(report.rows).toHaveLength(173);
    expect(report.rows.every((row) => row.outcome === "accepted_local_draft")).toBe(true);
    expect(new Set(products.map((product) => product.sourceKey)).size).toBe(173);
    expect(new Set(products.map((product) => product.id)).size).toBe(173);
  });

  it("keeps source identity distinct from merchant SKU and never invents missing values", () => {
    const skus = snapshot.products.filter((product) => product.row.source_sku !== "");
    expect(skus).toHaveLength(9);
    expect(skus.every((product) => product.sourceKey.startsWith("wc:"))).toBe(true);
    expect(snapshot.products.filter((product) => product.row.source_sku === "")).toHaveLength(164);
    expect(snapshot.products.filter((product) => product.pack === null)).toHaveLength(10);
    expect(snapshot.products.filter((product) => product.images.length === 0).map((product) => product.id)).toEqual([1257]);
    expect(snapshot.products.reduce((total, product) => total + product.images.length, 0)).toBe(340);
    expect(snapshot.products.find((product) => product.id === 488)?.pack).toBe(300);
    expect(snapshot.products.find((product) => product.id === 488)?.row.pack_evidence).toBe("product_description");
    expect(snapshot.products.every((product) => product.row.stock_quantity === "" && product.row.public_stock_status === "in_stock")).toBe(true);
    expect(snapshot.products.every((product) => product.row.public_purchasable === "True")).toBe(true);
  });

  it("preserves duplicate-like products, brand/category variants and missing relationships", () => {
    const byId = new Map(snapshot.products.map((product) => [product.id, product]));
    expect(byId.get(998)?.price).toBe(150);
    expect(byId.get(1277)?.price).toBe(160);
    expect(byId.get(998)?.row.product_name).toContain("Прекос");
    expect(byId.get(1277)?.row.product_name).toContain("Прекос");
    expect(byId.get(998)?.row.product_name).not.toBe(byId.get(1277)?.row.product_name);
    expect(byId.get(904)?.brands).toEqual([]);
    expect(byId.get(629)?.brands).toEqual([]);
    expect(byId.get(484)?.crop).toBe("Домати");
    expect(byId.get(484)?.candidate?.verification_status).toBe("unverified_merchant_description");
    expect(snapshot.brands.map((brand) => brand.name).sort()).toContain("Флориян");
    expect(snapshot.brands.map((brand) => brand.name).sort()).toContain("Флориан");
    expect(snapshot.products.some((product) => product.brands.length > 1)).toBe(true);
    expect(snapshot.products.some((product) => product.categories.length > 1)).toBe(true);
    for (const brand of snapshot.brands) {
      expect(brand.path.startsWith("/%D0%BC%D0%B0%D1%80%D0%BA%D0%B0/")).toBe(true);
    }
    for (const product of snapshot.products) {
      expect(product.path.startsWith("/produkt/")).toBe(true);
    }
  });

  it("keeps every cultivation row source-linked and unverified", () => {
    const candidates = snapshot.products.filter((product) => product.candidate !== null);
    expect(candidates).toHaveLength(43);
    expect(candidates.every((product) => product.candidate?.verification_status === "unverified_merchant_description")).toBe(true);
    expect(snapshot.products.filter((product) => product.candidate?.plant_spacing_cm_min && product.candidate?.row_spacing_cm_min)).toHaveLength(1);
  });

  it("produces a stable fingerprint and rejects changed or duplicate source identities", async () => {
    const again = await reconcile(archive);
    expect(again.report.fingerprint).toBe(snapshot.report.fingerprint);
    expect(again.report.fingerprint).toMatch(/^[a-f0-9]{64}$/);
    const temporary = await mkdtemp(join(tmpdir(), "semence-p02b-reconcile-"));
    cleanups.push(temporary);
    const textFiles = [
      "catalogue_staging.csv", "categories.csv", "brands.csv", "product_categories.csv", "product_brands.csv",
      "media_manifest.csv", "cultivation_candidates.csv", "legacy_routes.csv", "catalogue_staging.json",
      "extraction_report.json",
    ];
    for (const file of textFiles) await copyFile(join(archive, file), join(temporary, file));
    const json = JSON.parse(await readFile(join(temporary, "catalogue_staging.json"), "utf8"));
    json.products.push(json.products[0]);
    await writeFile(join(temporary, "catalogue_staging.json"), JSON.stringify(json));
    await expect(reconcile(temporary)).rejects.toThrow(/count mismatch|Duplicate/);
  });
});
