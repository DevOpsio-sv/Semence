import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseCsv } from "../app/modules/catalogue/import/csv.ts";
import { decimalUnits, legacyPath, normalizeSku, packUnits } from "../app/modules/catalogue/values.ts";
import { searchKey } from "../app/modules/catalogue/public-data.ts";

const categorySlugs: Record<string, string> = {
  19: "zelenchuci", 20: "podpravki", 21: "cvetya", 24: "domati", 25: "krastavici",
  29: "piper", 31: "korenoplodni", 32: "zele", 33: "salati", 34: "listni-zelenchuci",
  35: "fasul-bamya-bakla", 36: "tikvichki", 37: "patladzhan", 38: "praz-luk",
  40: "grah", 42: "carevica", 43: "dini",
};

const columns = {
  catalogue_staging: "source_key,source_product_id,source_sku,product_name,source_url,legacy_path,category_ids,category_paths,brand_ids,brands,pack_unit,pack_quantity,pack_evidence,net_seed_weight_g,seeds_per_pack,shipping_weight_g,price_eur,price_minor,regular_price_eur,currency,on_sale,public_stock_status,stock_quantity,public_purchasable,image_url,image_count,description_present,source_observed_on,verification_status",
  categories: "source_category_id,name,parent_source_category_id,path,source_url,direct_memberships",
  brands: "source_brand_id,brand_name,source_url,product_memberships",
  product_categories: "source_product_id,source_category_id",
  product_brands: "source_product_id,source_brand_id",
  media_manifest: "source_product_id,source_key,source_image_id,position,is_primary,source_image_url,alt_text,source_filename,download_status,rights_status",
  cultivation_candidates: "source_product_id,source_key,product_name,source_url,observed_on,verification_status,depth_cm_max,depth_cm_min,fruit_length_cm_max,fruit_length_cm_min,fruit_weight_g_max,fruit_weight_g_min,maturity_days_max,maturity_days_min,notes_bg,plant_height_cm_max,plant_height_cm_min,plant_spacing_cm_max,plant_spacing_cm_min,row_spacing_cm_max,row_spacing_cm_min,seed_count_reference_g,seed_count_reference_max,seed_count_reference_min,sowing_months",
  legacy_routes: "kind,source_id,source_url,legacy_path,target_path,decision",
} as const;
type File = keyof typeof columns;
type Row = Record<string, string>;

const expected = { products: 173, categories: 17, brands: 7, images: 340, packages: 163, candidates: 43, merchantSkus: 9 };

function requireValid(value: unknown, description: string): asserts value {
  if (!value) throw new Error(description);
}

function id(value: string) {
  requireValid(/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)), `Invalid source ID: ${value}`);
  return Number(value);
}

function sitePath(value: string, prefix: string) {
  const url = URL.parse(value);
  requireValid(url?.origin === "https://semence.bg" && !url.search && !url.hash && !url.username && !url.password,
    `Unexpected source URL: ${value}`);
  const path = legacyPath(url.pathname);
  requireValid(path?.startsWith(prefix), `Unexpected legacy path: ${value}`);
  return path;
}

function keyed(rows: Row[], key: string, kind: string) {
  const map = new Map<number, Row>();
  for (const row of rows) {
    const identity = id(row[key]);
    requireValid(!map.has(identity), `Duplicate ${kind} ID ${identity}`);
    map.set(identity, row);
  }
  return map;
}

function group<T>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const value = key(row);
    const subset = groups.get(value) ?? [];
    subset.push(row);
    groups.set(value, subset);
  }
  return groups;
}

function equalList(left: string[], right: string[]) {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}

function checkJson(raw: unknown, rows: Row[], key: string, name: string) {
  requireValid(Array.isArray(raw) && raw.length === rows.length, `JSON/CSV ${name} count mismatch`);
  const list = raw as Record<string, unknown>[];
  const indexed = new Map(list.map((row) => [String(row[key]), row]));
  requireValid(indexed.size === rows.length, `JSON/CSV duplicate ${name} IDs`);
  for (const row of rows) {
    const json = indexed.get(row[key]);
    requireValid(json, `Missing JSON ${name} ID ${row[key]}`);
    requireValid(equalList(Object.keys(json), Object.keys(row)), `JSON/CSV schema mismatch: ${name}`);
    for (const [field, value] of Object.entries(row)) {
      const actual = json[field];
      requireValid((Array.isArray(actual) ? actual.join(field === "brands" || field === "category_paths" ? " | " : "|") : String(actual ?? "")) ===
        (typeof actual === "boolean" ? value.toLowerCase() : value), `${name} ${row[key]}: differing ${field}`);
    }
  }
}

export async function reconcile(directory: string) {
  const files = {} as Record<File, Row[]>;
  const digest = createHash("sha256");
  const read = async (name: string) => {
    const bytes = await readFile(join(directory, name));
    digest.update(`${name}:${bytes.length}:`).update(bytes);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  };
  for (const name of Object.keys(columns) as File[]) {
    const [header, ...records] = parseCsv(await read(`${name}.csv`));
    requireValid(header?.cells.join(",") === columns[name], `Unexpected columns: ${name}.csv`);
    files[name] = records.map(({ cells, line }) => {
      requireValid(cells.length === header.cells.length, `${name}.csv line ${line}: wrong column count`);
      return Object.fromEntries(header.cells.map((column, i) => [column, cells[i]]));
    });
  }
  const json = JSON.parse(await read("catalogue_staging.json"));
  const extraction = JSON.parse(await read("extraction_report.json"));
  requireValid(json.source === "https://semence.bg" && /^\d{4}-\d{2}-\d{2}$/.test(json.observed_on) &&
    json.observed_on === extraction.observed_on, "Unexpected source or observation date");
  checkJson(json.products, files.catalogue_staging, "source_product_id", "product");
  checkJson(json.categories, files.categories, "source_category_id", "category");
  checkJson(json.brands, files.brands, "source_brand_id", "brand");
  checkJson(json.cultivation_candidates, files.cultivation_candidates, "source_product_id", "cultivation");
  const candidateRecords = new Map<number, unknown>(json.cultivation_candidates.map(
    (row: { source_product_id: number }) => [row.source_product_id, row],
  ));
  const rawProducts = keyed(files.catalogue_staging, "source_product_id", "product");
  const terms = keyed(files.categories, "source_category_id", "category");
  const brands = [...keyed(files.brands, "source_brand_id", "brand")].map(([key, row]) => {
    requireValid(row.brand_name.trim(), `Blank brand name: ${key}`);
    return { id: key, name: row.brand_name, url: row.source_url, path: sitePath(row.source_url, "/%D0%BC%D0%B0%D1%80%D0%BA%D0%B0/") };
  });
  const categories = [...terms].map(([key, row]) => {
    const slug = categorySlugs[key];
    requireValid(slug && row.name.trim(), `Unmapped category ${key}`);
    const parents = new Set([key]);
    let parent = row.parent_source_category_id;
    while (parent) {
      const parentId = id(parent);
      requireValid(!parents.has(parentId) && terms.has(parentId), `Invalid category hierarchy: ${key}`);
      parents.add(parentId);
      parent = terms.get(parentId)!.parent_source_category_id;
    }
    return { id: key, slug, name: row.name, parent: categorySlugs[row.parent_source_category_id] ?? null,
      depth: parents.size, path: sitePath(row.source_url, "/magazin/") };
  }).sort((a, b) => a.depth - b.depth || a.id - b.id);
  const categoryJoins = group(files.product_categories, (row) => row.source_product_id);
  const brandJoins = group(files.product_brands, (row) => row.source_product_id);
  const gallery = group(files.media_manifest, (row) => row.source_product_id);
  const imageIds = keyed(files.media_manifest, "source_image_id", "image");
  requireValid(new Set([...imageIds.values()].map((row) => row.source_image_url)).size === imageIds.size, "Duplicate image URL");
  for (const key of [...categoryJoins.keys(), ...brandJoins.keys(), ...gallery.keys()]) {
    requireValid(rawProducts.has(id(key)), `Dangling product join: ${key}`);
  }
  for (const { id: key } of categories) {
    const count = files.product_categories.filter((row) => row.source_category_id === String(key)).length;
    requireValid(count === Number(terms.get(key)!.direct_memberships), `Wrong category count for ${key}`);
  }
  for (const brand of files.brands) {
    const count = files.product_brands.filter((row) => row.source_brand_id === brand.source_brand_id).length;
    requireValid(count === Number(brand.product_memberships), `Wrong brand count for ${brand.source_brand_id}`);
  }
  const candidates = keyed(files.cultivation_candidates, "source_product_id", "cultivation");
  for (const [key, row] of candidates) {
    const product = rawProducts.get(key);
    requireValid(product && row.source_key === product.source_key && row.source_url === product.source_url &&
      row.product_name === product.product_name && row.observed_on === json.observed_on &&
      row.verification_status === "unverified_merchant_description", `Invalid candidate for ${key}`);
  }

  const seenSkus = new Set<string>();
  const rows: { sourceId: number; name: string; path: string; outcome: string; activation: string; issues: string[] }[] = [];
  const products = [...rawProducts].flatMap(([key, row]) => {
    const report = { sourceId: key, name: row.product_name, path: row.legacy_path, outcome: "blocked",
      activation: "blocked_pending_merchant_review", issues: [] as string[] };
    rows.push(report);
    try {
      const sourceKey = `wc:${key}`;
      requireValid(row.source_key === sourceKey && row.verification_status === "draft" &&
        row.source_observed_on === json.observed_on && row.product_name.trim(), "Invalid source product record");
      const path = sitePath(row.source_url, "/produkt/");
      requireValid(legacyPath(row.legacy_path) === path, "Product legacy URL mismatch");
      const price = decimalUnits(row.price_eur, 2);
      requireValid(price !== undefined && String(price) === row.price_minor && row.currency === "EUR", "Invalid EUR price");
      requireValid(!row.stock_quantity && !row.shipping_weight_g, "Unexpected stock or shipping data requires reconciliation");
      if (row.source_sku) {
        const sku = normalizeSku(row.source_sku);
        requireValid(sku && !seenSkus.has(sku), "Invalid or duplicate merchant SKU");
        seenSkus.add(sku);
      } else report.issues.push("merchant_sku_missing");
      const pack = row.pack_quantity ? decimalUnits(row.pack_quantity, 3) : null;
      if (row.pack_quantity || row.pack_unit) {
        requireValid(pack && packUnits.some((unit) => unit === row.pack_unit) &&
          (!(row.pack_unit === "seed" || row.pack_unit === "piece") || pack % 1000 === 0) &&
          ["product_title", "product_description"].includes(row.pack_evidence), "Invalid or unsupported pack evidence");
      } else report.issues.push("package_unknown");
      const categoryIDs = (categoryJoins.get(String(key)) ?? []).map((item) => item.source_category_id);
      requireValid(categoryIDs.length && new Set(categoryIDs).size === categoryIDs.length &&
        equalList(categoryIDs, row.category_ids.split("|")) && categoryIDs.every((entry) => terms.has(id(entry))), "Category join mismatch");
      const brandIDs = (brandJoins.get(String(key)) ?? []).map((item) => item.source_brand_id);
      requireValid(new Set(brandIDs).size === brandIDs.length &&
        equalList(brandIDs, row.brand_ids ? row.brand_ids.split("|") : []) &&
        brandIDs.every((entry) => brands.some((brand) => brand.id === id(entry))), "Brand join mismatch");
      if (!brandIDs.length) report.issues.push("brand_unknown");
      const images = (gallery.get(String(key)) ?? []).slice().sort((a, b) => id(a.position) - id(b.position)).map((image, index) => {
        requireValid(image.source_key === sourceKey && id(image.position) === index + 1 &&
          image.is_primary === (index === 0 ? "True" : "False"), "Image order or primary mismatch");
        sitePath(image.source_image_url, "/wp-content/uploads/");
        return { id: id(image.source_image_id), position: index, url: image.source_image_url, alt: image.alt_text || null };
      });
      requireValid(String(images.length) === row.image_count && (images[0]?.url ?? "") === row.image_url, "Image manifest mismatch");
      if (!images.length) report.issues.push("no_source_image");
      else report.issues.push("media_reuse_pending");
      if (candidates.has(key)) report.issues.push("cultivation_unverified");
      if (key === 998 || key === 1277) report.issues.push("prekos_price_and_identity_review");
      if (key === 484) report.issues.push("cultivar_claim_conflict");
      report.issues.push("physical_stock_unknown");
      report.outcome = "accepted_local_draft";
      const leaves = categoryIDs.filter((entry) => !categoryIDs.some((other) => terms.get(id(other))?.parent_source_category_id === entry));
      const crop = leaves.length === 1 ? terms.get(id(leaves[0]))!.name : null;
      return [{ id: key, sourceKey, row, path, price, pack: pack ?? null, crop,
        categories: categoryIDs.map((entry) => categorySlugs[entry]), brands: brandIDs.map(id), images,
        search: searchKey([row.product_name, row.source_sku, row.brands, ...categoryIDs.map((entry) => terms.get(id(entry))!.name)].join(" ")),
        candidate: candidateRecords.get(key) ?? null }];
    } catch (error) {
      report.issues.push(error instanceof Error ? error.message : String(error));
      return [];
    }
  });

  const mappings = [
    ...products.map(({ id: key, path, row }) => ({ kind: "product", id: key, path, url: row.source_url, target: `${path}/` })),
    ...categories.map(({ id: key, path, slug }) => ({ kind: "category", id: key, path, url: terms.get(key)!.source_url, target: `${path}/`, filter: `category=${slug}` })),
    ...brands.map(({ id: key, path, url }) => ({ kind: "brand", id: key, path, url, target: `${path}/`, filter: `brand=${key}` })),
  ];
  const legacy = new Map(files.legacy_routes.map((row) => [`${row.kind}:${row.source_id}`, row]));
  const errors: string[] = [];
  if (legacy.size !== files.legacy_routes.length || new Set(mappings.map(({ path }) => path)).size !== mappings.length) {
    errors.push("Duplicate legacy identity or normalized path");
  }
  for (const entry of mappings) {
    const original = legacy.get(`${entry.kind}:${entry.id}`);
    if (!original || original.source_url !== entry.url || legacyPath(original.legacy_path) !== entry.path ||
      original.target_path || original.decision !== "pending_review") errors.push(`Legacy mapping differs: ${entry.kind}:${entry.id}`);
  }
  if (legacy.size !== rawProducts.size + categories.length + brands.length) errors.push("Legacy row count mismatch");
  const actual = { products: rawProducts.size, categories: categories.length, brands: brands.length,
    images: imageIds.size, packages: files.catalogue_staging.filter((row) => row.pack_quantity).length,
    candidates: candidates.size, merchantSkus: files.catalogue_staging.filter((row) => row.source_sku).length };
  for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
    if (expected[key] !== actual[key]) errors.push(`${key}: expected ${expected[key]}, found ${actual[key]}`);
  }
  const fingerprint = digest.digest("hex");
  return { products, categories, brands, report: { fingerprint, source: json.source as string, observedOn: json.observed_on as string,
    expected, actual, accepted: products.length, blocked: rows.length - products.length, activationBlocked: rows.length,
    errors, rows, mappings } };
}

export type Snapshot = Awaited<ReturnType<typeof reconcile>>;
