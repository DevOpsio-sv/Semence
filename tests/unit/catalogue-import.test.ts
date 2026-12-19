import { describe, expect, it } from "vitest";
import { parseCsv } from "../../app/modules/catalogue/import/csv.ts";
import { validateImport } from "../../app/modules/catalogue/import/validate.ts";
import { decimalUnits, legacyPath } from "../../app/modules/catalogue/values.ts";
import { syntheticFiles } from "../fixtures/catalogue-v1.ts";

describe("versioned catalogue dry run", () => {
  it("parses UTF-8 BOM, escaped quotes, CRLF and physical line numbers", () => {
    expect(parseCsv('\uFEFFheader,value\r\n"а,""б""","line\r\nbreak"\r\nthird,fourth')).toEqual([
      { line: 1, cells: ["header", "value"] },
      { line: 2, cells: ['а,"б"', "line\nbreak"] },
      { line: 4, cells: ["third", "fourth"] },
    ]);
  });

  it("stores exact decimal units and rejects rounding, exponents, negatives and overflow", () => {
    expect(decimalUnits("0.29", 2)).toBe(29);
    expect(decimalUnits("90071992547409.91", 2)).toBe(Number.MAX_SAFE_INTEGER);
    for (const invalid of ["0.291", "1e2", "1,23", "-1", "90071992547409.92"]) {
      expect(decimalUnits(invalid, 2), invalid).toBeUndefined();
    }
  });

  it("groups variants, preserves unknowns, and fingerprints identical files deterministically", async () => {
    const files = syntheticFiles();
    const { plan, report } = await validateImport("synthetic-test", files);
    expect(report.counts).toEqual({ errors: 0, warnings: 3, rows: 2, products: 1, variants: 2 });
    expect(plan?.categories.map(({ slug }) => slug)).toEqual(["synthetic-crops", "synthetic-samples"]);
    expect(plan?.variants[0]).toMatchObject({ priceMinor: 29, physical: 0, packMilli: 125 });
    expect(plan?.variants[1]).toMatchObject({ priceMinor: null, physical: null, packMilli: null });
    expect(plan?.cultivation).toEqual([expect.objectContaining({ sku: "SYNTH-002", seeds: 5, plantMm: null })]);
    expect((await validateImport("synthetic-test", syntheticFiles())).report.fingerprint).toBe(report.fingerprint);
  });

  it("reports row-level duplicates, price, currency, missing fields, category, image and inventory errors together", async () => {
    const files = syntheticFiles();
    files["catalogue-v1.csv"] = files["catalogue-v1.csv"]!
      .replace("SYNTH-002", "synth-001").replace("0.29,EUR,0,1", "0.293,USD,-1,1")
      .replace("Synthetic sample,", ",").replace("synthetic/samples,", "unmapped,");
    files["media-v1.csv"] = files["media-v1.csv"]!.replace("https://example.invalid/synthetic.webp", "https://user:secret@example.invalid/synthetic.webp");
    const { plan, report } = await validateImport("synthetic-test", files);
    expect(plan).toBeNull();
    expect(report.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "duplicate_sku", line: 3, field: "sku", message: "Conflicts with line 2." }),
      expect.objectContaining({ code: "invalid_price", line: 2 }),
      expect.objectContaining({ code: "invalid_currency", line: 2 }),
      expect.objectContaining({ code: "invalid_quantity", field: "physical_units", line: 2 }),
      expect.objectContaining({ code: "required", field: "product_name", line: 2 }),
      expect.objectContaining({ code: "unmapped_category", line: 2 }),
      expect.objectContaining({ code: "invalid_url", file: "media-v1.csv", line: 2 }),
    ]));
  });

  it("rejects category cycles, invalid cultivation evidence and unknown cultivation columns", async () => {
    const files = syntheticFiles();
    files["categories-v1.csv"] = files["categories-v1.csv"]!.replace("Synthetic root,", "Synthetic root,synthetic-samples");
    files["cultivation-v1.csv"] = files["cultivation-v1.csv"]!.replace("2026-01-15", "2026-02-31");
    const first = await validateImport("synthetic-test", files);
    expect(first.plan).toBeNull();
    expect(first.report.issues.map(({ code }) => code)).toEqual(expect.arrayContaining(["invalid_hierarchy", "invalid_date"]));
    files["cultivation-v1.csv"] = files["cultivation-v1.csv"]!.replace("seeds_per_pack", "unsupported_field");
    const second = await validateImport("synthetic-test", files);
    expect(second.report.issues).toContainEqual(expect.objectContaining({ code: "invalid_header", file: "cultivation-v1.csv" }));
  });

  it("normalizes percent encoding and rejects collisions, chains, open redirects and traversal", async () => {
    expect(legacyPath("/%D0%B0/")).toBe(legacyPath("/а"));
    for (const path of ["//example.invalid", "/%2fother", "/x/%2e%2e", "/x/%252f", "/x?y", "/x#y", "/x\\y"]) {
      expect(legacyPath(path), path).toBeUndefined();
    }
    const files = syntheticFiles();
    files["redirects-v1.csv"] += "\n/%6Cegacy-synthetic/,/retained-synthetic,301\n/another,/legacy-synthetic,301\n";
    const { plan, report } = await validateImport("synthetic-test", files);
    expect(plan).toBeNull();
    expect(report.issues.map(({ code }) => code)).toEqual(expect.arrayContaining(["legacy_collision", "invalid_target"]));
  });

  it("does not accept an owner-verified row with unknown stock or without a primary image", async () => {
    const files = syntheticFiles();
    files["catalogue-v1.csv"] = files["catalogue-v1.csv"]!.replaceAll(",draft,", ",verified,");
    delete files["media-v1.csv"];
    const { plan, report } = await validateImport("synthetic-test", files);
    expect(plan).toBeNull();
    expect(report.issues.map(({ code }) => code)).toEqual(expect.arrayContaining(["missing_primary_image", "unverified_fields"]));
  });
});
