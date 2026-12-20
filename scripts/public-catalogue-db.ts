import { getPlatformProxy } from "wrangler";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { previewState, publicSource } from "../app/modules/catalogue/public-data.ts";
import type { Snapshot } from "./public-snapshot.ts";

export type Bound = {
  first(): Promise<unknown>;
  all(): Promise<{ results: Record<string, unknown>[] }>;
  run(): Promise<unknown>;
};
export type LocalDatabase = {
  prepare(query: string): { bind(...values: unknown[]): Bound };
  batch(statements: Bound[]): Promise<unknown>;
};

export function openPreviewDatabase(state = previewState) {
  return getPlatformProxy<{ DB: LocalDatabase }>({
    configPath: resolve("wrangler.jsonc"),
    remoteBindings: false,
    persist: { path: join(state, "v3") },
  });
}

export function openLocalDevDatabase(persistTo?: string) {
  return getPlatformProxy<{ DB: LocalDatabase }>({
    configPath: resolve("wrangler.jsonc"),
    remoteBindings: false,
    persist: persistTo ? { path: persistTo } : true,
  });
}

export async function openRemoteDevDatabase() {
  const source = (await readFile(resolve("wrangler.jsonc"), "utf8")).replace(/^\uFEFF/, "");
  const config = JSON.parse(source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""));
  if (config.d1_databases?.[0]?.database_name !== "semence-dev" ||
    config.d1_databases?.[0]?.database_id !== "921dfc88-6dd7-40bb-a075-45b3fe9204a6") {
    throw new Error("Remote DEV database identity in wrangler.jsonc is not the authorized target.");
  }
  config.d1_databases[0].remote = true;
  if (config.r2_buckets?.[0]) config.r2_buckets[0].remote = true;
  const dir = resolve(".wrangler");
  await mkdir(dir, { recursive: true });
  const configPath = join(dir, "remote-dev.json");
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
  return getPlatformProxy<{
    DB: LocalDatabase;
    MEDIA: {
      head(key: string): Promise<unknown>;
      put(key: string, value: Buffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
    };
  }>({
    configPath,
    remoteBindings: true,
  });
}

export async function applyPublicSnapshot(db: LocalDatabase, { products, categories, brands, report }: Snapshot) {
  if (report.errors.length || report.blocked || products.length !== report.expected.products) {
    throw new Error("Unreconciled input: no writes were performed.");
  }
  const receipt = () => db.prepare("SELECT 1 FROM catalogue_imports WHERE source_system = ? AND fingerprint = ?")
    .bind(publicSource, report.fingerprint).first();
  if (await receipt()) return "already-applied";

  const statements: Bound[] = [];
  function insert(table: string, columns: string, rows: unknown[][]) {
    if (!rows.length) return;
    const width = rows[0].length;
    const perStatement = Math.floor(90 / width);
    for (let index = 0; index < rows.length; index += perStatement) {
      const batch = rows.slice(index, index + perStatement);
      const values = batch.map(() => `(${Array<string>(width).fill("?").join(",")})`).join(",");
      statements.push(db.prepare(`INSERT INTO ${table} (${columns}) VALUES ${values}`).bind(...batch.flat()));
    }
  }
  insert("catalogue_imports", "source_system,fingerprint,contract_version", [[publicSource, report.fingerprint, 1]]);
  insert("catalogue_categories", "slug,name,parent_slug", categories.map((item) => [item.slug, item.name, item.parent]));
  insert("catalogue_public_brands", "id,name,source_url", brands.map((item) => [item.id, item.name, item.url]));
  insert("catalogue_products", "id,slug,name,crop", products.map((item) =>
    [item.sourceKey, `wc-${item.id}`, item.row.product_name, item.crop]));
  insert("catalogue_product_sources", "source_system,external_product_id,product_id", products.map((item) =>
    [publicSource, String(item.id), item.sourceKey]));
  insert("catalogue_public_review", `product_id,source_product_id,source_system,fingerprint,merchant_sku,source_url,
    observed_on,price_minor,currency,pack_unit,pack_milli,search_key,observation,cultivation_candidate`, products.map((item) =>
    [item.sourceKey, item.id, publicSource, report.fingerprint, item.row.source_sku || null, item.row.source_url,
      report.observedOn, item.price, "EUR", item.row.pack_unit || null, item.pack, item.search,
      JSON.stringify(item.row), item.candidate === null ? null : JSON.stringify(item.candidate)]));
  insert("catalogue_product_categories", "product_id,category_slug", products.flatMap((item) =>
    item.categories.map((category) => [item.sourceKey, category])));
  insert("catalogue_public_product_brands", "product_id,brand_id", products.flatMap((item) =>
    item.brands.map((brand) => [item.sourceKey, brand])));
  insert("catalogue_product_media", "product_id,position,source_url,alt_text", products.flatMap((item) =>
    item.images.map((image) => [item.sourceKey, image.position, image.url, image.alt])));
  insert("catalogue_public_images", "image_id,product_id,position", products.flatMap((item) =>
    item.images.map((image) => [image.id, item.sourceKey, image.position])));
  insert("catalogue_public_paths", "path,product_id,category_slug,brand_id", [
    ...products.map((item) => [item.path, item.sourceKey, null, null]),
    ...categories.map((item) => [item.path, null, item.slug, null]),
    ...brands.map((item) => [item.path, null, null, item.id]),
  ]);
  try {
    for (let index = 0; index < statements.length; index += 40) {
      await db.batch(statements.slice(index, index + 40));
    }
  } catch (error) {
    if (await receipt()) return "already-applied";
    throw error;
  }
  return "applied";
}
