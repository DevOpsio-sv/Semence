import { decimalUnits, httpReference, legacyPath, normalizeSku, packUnits, productPath, slugPattern } from "../values.ts";
import type { Product } from "../types.ts";
import { CsvSyntaxError, parseCsv } from "./csv.ts";
import { contractVersion, csvHeaders } from "./contract.ts";
import type { CsvField, CsvFile, ImportFiles, ImportIssue, NormalizedImport } from "./contract.ts";

type ReportIssue = (field: string, code: string, message: string, severity?: ImportIssue["severity"]) => void;
type Row<F extends CsvFile> = { line: number; values: Record<CsvField<F>, string>; issue: ReportIssue };

function readRows<F extends CsvFile>(files: ImportFiles, file: F, issues: ImportIssue[]): Row<F>[] {
  const contents = files[file];
  if (contents === undefined && file !== "catalogue-v1.csv" && file !== "categories-v1.csv") return [];
  const addIssue = (line: number): ReportIssue =>
    (field, code, message, severity = "error") => issues.push({ file, line, field, code, message, severity });
  try {
    const [header, ...rows] = parseCsv(contents ?? "");
    const expected = csvHeaders[file];
    if (!header || header.cells.length !== expected.length ||
      expected.some((column, index) => column !== header.cells[index])) {
      const unknown = header?.cells.filter((column) => !(expected as readonly string[]).includes(column)) ?? [];
      addIssue(1)("", "invalid_header", `Expected: ${expected.join(", ")}.${unknown.length ? ` Unknown columns: ${unknown.join(", ")}.` : ""}`);
      return [];
    }
    return rows.flatMap(({ line, cells }) => {
      if (cells.length === 1 && cells[0].trim() === "") return [];
      if (cells.length !== expected.length) {
        addIssue(line)("", "column_count", `Expected ${expected.length} fields, received ${cells.length}.`);
        return [];
      }
      const values = Object.fromEntries(expected.map((column, index) => [column, cells[index].trim()])) as Row<F>["values"];
      return [{ line, values, issue: addIssue(line) }];
    });
  } catch (error) {
    if (!(error instanceof CsvSyntaxError)) throw error;
    addIssue(error.line)("", "csv_syntax", error.message);
    return [];
  }
}

function required(value: string, field: string, issue: ReportIssue) {
  if (!value) issue(field, "required", "Required value is missing.");
  return value;
}

function token(value: string, field: string, issue: ReportIssue) {
  if (required(value, field, issue) && (value.length > 100 || !slugPattern.test(value))) {
    issue(field, "invalid_slug", "Use lowercase ASCII letters, digits and interior hyphens (max 100).");
  }
  return value;
}

function unique(seen: Map<string, number>, key: string, line: number, field: string, issue: ReportIssue, code = "duplicate") {
  if (!key) return false;
  const firstLine = seen.get(key);
  if (firstLine !== undefined) {
    issue(field, code, `Conflicts with line ${firstLine}.`);
    return false;
  }
  seen.set(key, line);
  return true;
}

function quantity(value: string, scale: number, minimum: number, field: string, issue: ReportIssue) {
  if (!value) return null;
  const parsed = decimalUnits(value, scale);
  if (parsed === undefined || parsed < minimum) {
    issue(field, field === "price" ? "invalid_price" : "invalid_quantity",
      `Use a ${minimum ? "positive" : "nonnegative"} ${scale ? `decimal with up to ${scale} decimal places` : "integer"} within range.`);
    return null;
  }
  return parsed;
}

function reference(value: string, field: string, issue: ReportIssue) {
  const url = httpReference(value);
  if (!url) issue(field, "invalid_url", "Use an absolute HTTP(S) URL without credentials or spaces.");
  return url ?? "";
}

function categoriesFrom(rows: Row<"categories-v1.csv">[], plan: NormalizedImport) {
  const sourceKeys = new Map<string, number>();
  const slugs = new Map<string, number>();
  const mapping = new Map<string, string>();
  const definitions = new Map<string, Row<"categories-v1.csv">>();
  for (const row of rows) {
    const { line, values: v, issue } = row;
    const key = required(v.source_category, "source_category", issue);
    const slug = token(v.slug, "slug", issue);
    required(v.name, "name", issue);
    if (v.parent_slug) token(v.parent_slug, "parent_slug", issue);
    if (unique(sourceKeys, key, line, "source_category", issue)) mapping.set(key, slug);
    if (unique(slugs, slug, line, "slug", issue)) definitions.set(slug, row);
  }

  const pending = new Map<string, Row<"categories-v1.csv">[]>();
  const ready: Row<"categories-v1.csv">[] = [];
  for (const row of definitions.values()) {
    const parent = row.values.parent_slug;
    if (!parent) ready.push(row);
    else if (!definitions.has(parent)) row.issue("parent_slug", "unknown_parent", "Parent slug was not declared.");
    else {
      const siblings = pending.get(parent) ?? [];
      siblings.push(row);
      pending.set(parent, siblings);
    }
  }
  const emitted = new Set<string>();
  for (const { values: v } of ready) {
    plan.categories.push({ slug: v.slug, name: v.name, parent: v.parent_slug || null });
    emitted.add(v.slug);
    for (const child of pending.get(v.slug) ?? []) ready.push(child);
  }
  for (const row of definitions.values()) {
    if (!emitted.has(row.values.slug) && definitions.has(row.values.parent_slug)) {
      row.issue("parent_slug", "invalid_hierarchy", "Category is in a cycle or its parent chain is invalid.");
    }
  }
  return mapping;
}

function catalogueFrom(rows: Row<"catalogue-v1.csv">[], mapping: Map<string, string>, plan: NormalizedImport) {
  const products = new Map<string, NormalizedImport["products"][number]>();
  const slugOwners = new Map<string, string>();
  const manufacturers = new Map<string, string>();
  const externalIds = new Map<string, number>();
  const skus = new Map<string, number>();
  const verifiedRows: Row<"catalogue-v1.csv">[] = [];
  for (const row of rows) {
    const { line, values: v, issue } = row;
    const externalProductId = required(v.external_product_id, "external_product_id", issue);
    const externalId = required(v.external_variant_id, "external_variant_id", issue);
    const sku = normalizeSku(v.sku) ?? "";
    if (!sku) {
      issue("sku", v.sku ? "invalid_sku" : "required", "Supply a stable SKU of 1–64 ASCII letters, digits, dots, underscores or hyphens, starting with a letter or digit.");
    }
    const newSku = unique(skus, sku, line, "sku", issue, "duplicate_sku");
    const newId = unique(externalIds, externalId, line, "external_variant_id", issue);
    const product: Product = {
      slug: token(v.product_slug, "product_slug", issue),
      name: required(v.product_name, "product_name", issue),
      description: v.description || null,
      crop: v.crop || null,
      manufacturerKey: v.manufacturer_key || null,
      seoTitle: v.seo_title || null,
      seoDescription: v.seo_description || null,
    };
    if (v.manufacturer_key || v.manufacturer_name) {
      const key = token(v.manufacturer_key, "manufacturer_key", issue);
      const name = required(v.manufacturer_name, "manufacturer_name", issue);
      const previous = manufacturers.get(key);
      if (previous !== undefined && previous !== name) issue("manufacturer_name", "conflict", "Manufacturer key has conflicting names.");
      manufacturers.set(key, name);
    }
    const categories = [...new Set(v.source_category.split("|").map((key) => key.trim()))].map((key) => {
      const category = mapping.get(key);
      if (!category) issue("source_category", "unmapped_category", "Every category key must be mapped in categories-v1.csv.");
      return category ?? "";
    }).sort();

    const existing = products.get(externalProductId);
    for (const field of Object.keys(product) as (keyof Product)[]) {
      if (existing && existing[field] !== product[field]) {
        issue("external_product_id", "product_conflict", `Variants of the same product disagree on ${field}.`);
      }
    }
    if (existing && existing.categories.join("|") !== categories.join("|")) {
      issue("source_category", "product_conflict", "Variants of the same product must have the same category mappings.");
    }
    const slugOwner = slugOwners.get(product.slug);
    if (slugOwner !== undefined && slugOwner !== externalProductId) issue("product_slug", "slug_collision", "Slug belongs to more than one product ID.");
    slugOwners.set(product.slug, externalProductId);
    if (!existing) products.set(externalProductId, { ...product, externalId: externalProductId, categories });

    const unit = packUnits.find((entry) => entry === v.pack_unit) ?? null;
    if (v.pack_unit && !unit) issue("pack_unit", "invalid_unit", "Use seed, piece, g or kg.");
    const integralPack = unit === "seed" || unit === "piece";
    const packMilli = quantity(v.pack_quantity, integralPack ? 0 : 3, 1, "pack_quantity", issue);
    const scaledPack = packMilli === null ? null : packMilli * (integralPack ? 1000 : 1);
    if (scaledPack !== null && !Number.isSafeInteger(scaledPack)) issue("pack_quantity", "invalid_quantity", "Quantity exceeds the scaled integer range.");
    if (Boolean(v.pack_unit) !== Boolean(v.pack_quantity)) issue("pack_quantity", "incomplete_pack", "Provide both unit and quantity or leave both blank.");
    const priceMinor = quantity(v.price, 2, 0, "price", issue);
    if ((v.currency && v.currency !== "EUR") || (v.price && v.currency !== "EUR") || (!v.price && v.currency)) {
      issue("currency", "invalid_currency", "Supply explicit EUR with a price, or leave both fields blank. No conversions are performed.");
    }
    const physical = quantity(v.physical_units, 0, 0, "physical_units", issue);
    const lowStockThreshold = quantity(v.low_stock_threshold, 0, 0, "low_stock_threshold", issue);
    const sourceUrl = reference(v.source_url, "source_url", issue);
    const verified = v.verification_status === "verified";
    if (!(verified || v.verification_status === "draft")) issue("verification_status", "invalid_status", "Use draft or verified.");
    if (verified) {
      if (scaledPack === null || priceMinor === null || physical === null) {
        issue("verification_status", "unverified_fields", "Verified rows require known packaging, price and physical stock.");
      }
      verifiedRows.push(row);
    } else if (scaledPack === null || priceMinor === null || physical === null) {
      issue("verification_status", "unknown_draft_fields", "Unknown packaging, price or stock remains unset.", "warning");
    }
    if (newSku && newId) {
      plan.variants.push({
        externalId, externalProductId, sku, sourceUrl, line, verified, label: v.variant_label || null,
        unit, packMilli: scaledPack, priceMinor, currency: v.currency === "EUR" ? "EUR" : null, physical, lowStockThreshold,
      });
    }
  }
  plan.products = [...products.values()];
  plan.manufacturers = [...manufacturers].map(([key, name]) => ({ key, name }));
  return { products, skus, verifiedRows };
}

function mediaFrom(rows: Row<"media-v1.csv">[], products: Map<string, Product>, plan: NormalizedImport) {
  const positions = new Map<string, number>();
  const references = new Map<string, number>();
  const primary = new Set<string>();
  for (const { values: v, line, issue } of rows) {
    if (!products.has(v.external_product_id)) issue("external_product_id", "unknown_product", "Product was not declared.");
    const position = quantity(required(v.position, "position", issue), 0, 0, "position", issue);
    const url = reference(v.image_url, "image_url", issue);
    if (url && new URL(url).hash) issue("image_url", "invalid_image", "Image references must not include a fragment.");
    unique(references, JSON.stringify([v.external_product_id, url]), line, "image_url", issue);
    if (position === null) continue;
    if (position > 999) issue("position", "invalid_quantity", "Image position must be within 0–999.");
    unique(positions, JSON.stringify([v.external_product_id, position]), line, "position", issue);
    if (position === 0 && url && v.alt_text) primary.add(v.external_product_id);
    plan.media.push({ externalProductId: v.external_product_id, position, url, altText: v.alt_text || null });
  }
  return primary;
}

function cultivationFrom(rows: Row<"cultivation-v1.csv">[], skus: Map<string, number>, plan: NormalizedImport) {
  const seen = new Map<string, number>();
  for (const { values: v, line, issue } of rows) {
    const sku = normalizeSku(v.sku) ?? "";
    if (!skus.has(sku)) issue("sku", "unknown_sku", "SKU was not declared.");
    unique(seen, sku, line, "sku", issue);
    const plantMm = quantity(v.plant_spacing_cm, 1, 1, "plant_spacing_cm", issue);
    const rowMm = quantity(v.row_spacing_cm, 1, 1, "row_spacing_cm", issue);
    const seeds = quantity(v.seeds_per_pack, 0, 1, "seeds_per_pack", issue);
    if (Boolean(v.plant_spacing_cm) !== Boolean(v.row_spacing_cm)) {
      issue("row_spacing_cm", "incomplete_spacing", "Both spacings must be supplied together.");
    }
    if (!v.plant_spacing_cm || !v.row_spacing_cm || !v.seeds_per_pack) {
      issue("sku", "unknown_cultivation", "Blank cultivation values remain unknown; nothing is inferred from weight.", "warning");
    }
    if (!v.plant_spacing_cm && !v.row_spacing_cm && !v.seeds_per_pack && !v.source_url && !v.verified_on) continue;
    const sourceUrl = reference(v.source_url, "source_url", issue);
    const date = Date.parse(`${v.verified_on}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.verified_on) || !Number.isFinite(date) ||
      new Date(date).toISOString().slice(0, 10) !== v.verified_on) {
      issue("verified_on", "invalid_date", "Supply a real ISO calendar date (YYYY-MM-DD) for known cultivation values.");
    }
    if (plantMm === null && rowMm === null && seeds === null) {
      issue("sku", "missing_cultivation_value", "Supply at least one observation or leave the whole profile blank.");
      continue;
    }
    plan.cultivation.push({ sku, plantMm, rowMm, seeds, sourceUrl, verifiedOn: v.verified_on });
  }
}

function redirectsFrom(rows: Row<"redirects-v1.csv">[], plan: NormalizedImport) {
  const seen = new Map<string, number>();
  const actions = new Map<string, string>();
  const destinations = new Set(plan.products.map((product) => productPath(product.slug)));
  const protectedPaths = new Set(["/", "/shop", "/journal", "/garden-planner", "/healthz", "/robots.txt"]);
  for (const { values: v } of rows) {
    const source = legacyPath(v.source_path);
    if (source) actions.set(source, v.status);
  }
  for (const { values: v, line, issue } of rows) {
    const source = legacyPath(v.source_path);
    const target = v.target_path ? legacyPath(v.target_path) : null;
    const status = v.status === "200" ? 200 : v.status === "301" ? 301 : v.status === "410" ? 410 : null;
    if (!source) issue("source_path", "invalid_path", "Use a rooted path without authority, query, fragment or traversal.");
    if (v.target_path && !target) issue("target_path", "invalid_path", "Use a safe rooted target path.");
    if (!status) issue("status", "invalid_status", "Use 200, 301 or 410.");
    if (!source || target === undefined || !status) continue;
    unique(seen, source, line, "source_path", issue, "legacy_collision");
    if ((status === 200 && target !== source) || (status === 410 && target !== null)) {
      issue("target_path", "invalid_target", "200 retains the identical path; 410 requires a blank target.");
    }
    if (status !== 200 && (destinations.has(source) || protectedPaths.has(source))) {
      issue("source_path", "legacy_collision", "A redirect or removal cannot replace a planned canonical product path or an existing route.");
    }
    if (status === 301 && (!target || target === source || (actions.has(target) && actions.get(target) !== "200") ||
      (!destinations.has(target) && !protectedPaths.has(target) && actions.get(target) !== "200"))) {
      issue("target_path", "invalid_target", "301 must point directly to a distinct existing route, planned product URL or retained 200 path.");
    }
    plan.redirects.push({ source, target, status });
  }
}

export async function validateImport(source: string, files: ImportFiles) {
  const issues: ImportIssue[] = [];
  if (source.length > 100 || !slugPattern.test(source)) {
    issues.push({ file: "source", line: 0, field: "source", code: "invalid_source", severity: "error", message: "Use a stable lowercase source-system slug (max 100)." });
  }
  const names = Object.keys(csvHeaders) as CsvFile[];
  const payload = JSON.stringify([contractVersion, ...names.map((name) => [name, files[name] ?? null])]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  const fingerprint = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const plan: NormalizedImport = {
    source, fingerprint, products: [], variants: [], categories: [], manufacturers: [], media: [],
    attributes: [], cultivation: [], redirects: [],
  };
  const rows = readRows(files, "catalogue-v1.csv", issues);
  if (!rows.length) issues.push({ file: "catalogue-v1.csv", line: 1, field: "", code: "empty_catalogue", severity: "error", message: "At least one catalogue row is required." });
  const mapping = categoriesFrom(readRows(files, "categories-v1.csv", issues), plan);
  const { products, skus, verifiedRows } = catalogueFrom(rows, mapping, plan);
  const primary = mediaFrom(readRows(files, "media-v1.csv", issues), products, plan);
  for (const { values, issue } of verifiedRows) {
    if (!primary.has(values.external_product_id)) issue("verification_status", "missing_primary_image", "Verified products require a position-0 image with alternative text.");
  }
  const attributes = new Map<string, number>();
  for (const { values: v, line, issue } of readRows(files, "attributes-v1.csv", issues)) {
    if (!products.has(v.external_product_id)) issue("external_product_id", "unknown_product", "Product was not declared.");
    const key = token(v.attribute_key, "attribute_key", issue);
    const value = required(v.value, "value", issue);
    if (unique(attributes, JSON.stringify([v.external_product_id, key]), line, "attribute_key", issue)) {
      plan.attributes.push({ externalProductId: v.external_product_id, key, value });
    }
  }
  cultivationFrom(readRows(files, "cultivation-v1.csv", issues), skus, plan);
  redirectsFrom(readRows(files, "redirects-v1.csv", issues), plan);
  const errors = issues.filter((issue) => issue.severity === "error").length;
  return {
    report: {
      version: contractVersion, source, fingerprint,
      counts: { rows: rows.length, products: plan.products.length, variants: plan.variants.length, errors, warnings: issues.length - errors }, issues,
    },
    plan: errors ? null : plan,
  };
}
