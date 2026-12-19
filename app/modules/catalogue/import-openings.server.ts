import { categoryInsert, mediaInsert, productInsert, variantInsert } from "./catalogue.server.ts";
import { stockStatement } from "./inventory.server.ts";
import { contractVersion } from "./import/contract.ts";
import type { ImportFiles } from "./import/contract.ts";
import { validateImport } from "./import/validate.ts";

// Opening-only writer exercised in isolated D1 tests. No CLI, route or Worker
// calls it. Updates to existing listings are a separate reconciliation step.
export async function applyOpeningSnapshot(db: D1Database, source: string, files: ImportFiles) {
  const { plan, report } = await validateImport(source, files);
  if (!plan) return { status: "invalid" as const, report };

  const receipt = () => db.prepare("SELECT 1 FROM catalogue_imports WHERE source_system = ? AND fingerprint = ?")
    .bind(source, plan.fingerprint).first();
  if (await receipt()) return { status: "already-applied" as const, report };

  const statements = [
    db.prepare("INSERT INTO catalogue_imports (source_system, fingerprint, contract_version) VALUES (?, ?, ?)")
      .bind(source, plan.fingerprint, contractVersion),
    ...plan.manufacturers.map(({ key, name }) => db.prepare(
      "INSERT INTO catalogue_manufacturers (manufacturer_key, name) VALUES (?, ?)",
    ).bind(key, name)),
    ...plan.categories.map((category) => categoryInsert(db, category)),
  ];
  const productIds = new Map<string, string>();
  const productId = (externalId: string) => {
    const id = productIds.get(externalId);
    if (!id) throw new Error("Import plan references a missing product.");
    return id;
  };
  for (const product of plan.products) {
    const id = crypto.randomUUID();
    productIds.set(product.externalId, id);
    statements.push(
      productInsert(db, id, product),
      db.prepare("INSERT INTO catalogue_product_sources (source_system, external_product_id, product_id) VALUES (?, ?, ?)")
        .bind(source, product.externalId, id),
      ...product.categories.map((category) => db.prepare(
        "INSERT INTO catalogue_product_categories (product_id, category_slug) VALUES (?, ?)",
      ).bind(id, category)),
    );
  }
  for (const variant of plan.variants) {
    statements.push(
      variantInsert(db, productId(variant.externalProductId), variant),
      db.prepare(`
        INSERT INTO catalogue_variant_sources
          (source_system, external_variant_id, external_product_id, sku, source_url, fingerprint, source_row, verification_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(source, variant.externalId, variant.externalProductId, variant.sku, variant.sourceUrl,
        plan.fingerprint, variant.line, variant.verified ? "verified" : "draft"),
    );
    if (variant.physical !== null) {
      statements.push(stockStatement(db, {
        kind: "opening", sku: variant.sku, quantity: variant.physical,
        requestId: JSON.stringify(["import", source, variant.externalId]), actorRef: `import:${source}`,
      }));
    }
  }
  for (const media of plan.media) statements.push(mediaInsert(db, productId(media.externalProductId), media));
  for (const attribute of plan.attributes) {
    statements.push(db.prepare(`
      INSERT INTO catalogue_product_attributes (product_id, attribute_key, value_text) VALUES (?, ?, ?)
    `).bind(productId(attribute.externalProductId), attribute.key, attribute.value));
  }
  for (const profile of plan.cultivation) {
    statements.push(db.prepare(`
      INSERT INTO catalogue_cultivation_profiles (sku, plant_spacing_mm, row_spacing_mm, seeds_per_pack, source_url, verified_on)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(profile.sku, profile.plantMm, profile.rowMm, profile.seeds, profile.sourceUrl, profile.verifiedOn));
  }
  for (const redirect of plan.redirects) {
    statements.push(db.prepare("INSERT INTO catalogue_legacy_urls (source_path, target_path, status) VALUES (?, ?, ?)")
      .bind(redirect.source, redirect.target, redirect.status));
  }
  try {
    await db.batch(statements);
  } catch (error) {
    // A concurrent attempt with the same receipt may have won. Its transaction
    // must be fully committed before its receipt is observable.
    if (await receipt()) return { status: "already-applied" as const, report };
    throw error;
  }
  return { status: "applied" as const, report };
}
