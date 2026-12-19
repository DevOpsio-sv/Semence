import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import sharp from "sharp";
import { getPlatformProxy } from "wrangler";
import { imageDerivatives } from "../../scripts/catalogue-media.ts";
import { cropToFourByThree, preparePhotography } from "../../scripts/catalogue-photography.ts";
import { sourcedPhotos } from "../../app/modules/catalogue/photography.ts";
import { applyPublicSnapshot } from "../../scripts/public-catalogue-db.ts";
import { reconcile } from "../../scripts/public-snapshot.ts";

const archive = resolve("docs/SEMENCE_P02_PUBLIC_CATALOGUE");
const publicSource = "semence-bg-public";
let state: string;
let db: D1Database;
let dispose: (() => Promise<void>) | undefined;
let snapshot: Awaited<ReturnType<typeof reconcile>>;

beforeAll(async () => {
  snapshot = await reconcile(archive);
  for (let attempt = 0; ; attempt += 1) {
    state = await mkdtemp(join(tmpdir(), "semence-p02b-"));
    try {
      execFileSync(process.execPath, [
        resolve("node_modules/wrangler/bin/wrangler.js"), "d1", "migrations", "apply",
        "semence-dev", "--local", "--persist-to", state,
      ], { encoding: "utf8", timeout: 40000, env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } });
      break;
    } catch (error) {
      await rm(state, { recursive: true, force: true });
      if (attempt >= 1) throw error;
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 1500));
    }
  }
  const platform = await getPlatformProxy<{ DB: D1Database }>({
    configPath: resolve("wrangler.jsonc"), persist: { path: join(state, "v3") }, remoteBindings: false,
  });
  db = platform.env.DB;
  dispose = platform.dispose;
}, 120000);

afterAll(async () => {
  try {
    await dispose?.();
  } finally {
    if (state) await rm(state, { recursive: true, force: true });
  }
});

it("rolls back completely on collision and applies the reconciled snapshot at most once", async () => {
  await db.prepare("INSERT INTO catalogue_products (id, slug, name) VALUES ('wc:973', 'blocker', 'Blocker')").run();
  await expect(applyPublicSnapshot(db as never, snapshot)).rejects.toThrow(/UNIQUE|PRIMARY/);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_imports WHERE source_system = ?")
    .bind(publicSource).first("total")).toBe(0);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_review").first("total")).toBe(0);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_categories").first("total")).toBe(0);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_paths").first("total")).toBe(0);
  await db.prepare("DELETE FROM catalogue_products WHERE id = 'wc:973'").run();

  expect(await applyPublicSnapshot(db as never, snapshot)).toBe("applied");
  expect(await applyPublicSnapshot(db as never, snapshot)).toBe("already-applied");
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_imports WHERE source_system = ?")
    .bind(publicSource).first("total")).toBe(1);
  expect((await db.prepare("PRAGMA foreign_key_check").all()).results).toEqual([]);
});

it("imports every catalogue record as a non-sellable draft with unknown stock preserved", async () => {
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_products").first("total")).toBe(173);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_products WHERE publication_status = 'draft'").first("total")).toBe(173);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_products WHERE publication_status = 'published'").first("total")).toBe(0);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_variants").first("total")).toBe(0);
  expect(await db.prepare("SELECT count(*) AS total FROM inventory_movements").first("total")).toBe(0);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_review").first("total")).toBe(173);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_review WHERE merchant_sku IS NULL").first("total")).toBe(164);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_review WHERE merchant_sku IS NOT NULL").first("total")).toBe(9);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_review WHERE pack_milli IS NULL").first("total")).toBe(10);
  expect(await db.prepare("SELECT min(price_minor) AS low, max(price_minor) AS high, sum(price_minor <= 0) AS zero FROM catalogue_public_review")
    .first()).toEqual({ low: 50, high: 315, zero: 0 });
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_review WHERE json_type(observation, '$.stock_quantity') IN ('integer', 'real')").first("total")).toBe(0);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_review WHERE cultivation_candidate IS NOT NULL").first("total")).toBe(43);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_brands").first("total")).toBe(7);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_categories").first("total")).toBe(17);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_paths").first("total")).toBe(197);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_paths WHERE product_id IS NOT NULL").first("total")).toBe(173);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_paths WHERE category_slug IS NOT NULL").first("total")).toBe(17);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_paths WHERE brand_id IS NOT NULL").first("total")).toBe(7);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_product_media").first("total")).toBe(340);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_images").first("total")).toBe(340);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_images WHERE product_id = 'wc:1257'").first("total")).toBe(0);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_legacy_urls").first("total")).toBe(0);
  expect(await db.prepare("SELECT slug FROM catalogue_products WHERE id = 'wc:1280'").first("slug")).toBe("wc-1280");
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_product_brands").first("total")).toBeGreaterThan(173);
  expect(await db.prepare("SELECT count(*) AS total FROM catalogue_product_categories").first("total")).toBeGreaterThan(173);
});

it("keeps only local derivative registry rows with valid format, size and checksums", async () => {
  const sha = "a".repeat(64);
  const other = "b".repeat(64);
  await db.prepare(`INSERT INTO catalogue_public_derivatives
    (image_id, format, width, height, bytes, source_sha256, derivative_sha256) VALUES (?, 'avif', 240, 357, 1000, ?, ?)`)
    .bind(1282, sha, other).run();
  await expect(db.prepare(`INSERT INTO catalogue_public_derivatives
    (image_id, format, width, height, bytes, source_sha256, derivative_sha256) VALUES (?, 'jpg', 240, 357, 1000, ?, ?)`)
    .bind(1282, sha, other).run()).rejects.toThrow(/CHECK/);
  await expect(db.prepare(`INSERT INTO catalogue_public_derivatives
    (image_id, format, width, height, bytes, source_sha256, derivative_sha256) VALUES (?, 'webp', 1601, 357, 1000, ?, ?)`)
    .bind(1282, sha, other).run()).rejects.toThrow(/CHECK/);
  await expect(db.prepare(`INSERT INTO catalogue_public_derivatives
    (image_id, format, width, height, bytes, source_sha256, derivative_sha256) VALUES (?, 'webp', 480, 357, 1000, ?, 'short')`)
    .bind(1282, sha).run()).rejects.toThrow(/CHECK/);
  await db.prepare("DELETE FROM catalogue_public_derivatives WHERE image_id = 1282").run();
});

it("enforces the SEM-P02C media role, library and derivative constraints", async () => {
  const sha = "c".repeat(64);
  const libraryColumns = `(asset_key, asset_role, crop_key, source_file, alt_text, label, width, height,
    source_sha256, provenance, attribution, licence, review_status, added_on)`;
  await expect(db.prepare(`INSERT INTO catalogue_public_media_library ${libraryColumns}
    VALUES ('bad-verified', 'verified_cultivar', 'domati', 'bad.webp', 'Bad', NULL, 512, 512, ?, 'p', 'a', 'l',
      'requires_merchant_confirmation', '2026-12-19')`).bind(sha).run()).rejects.toThrow(/CHECK/);
  await expect(db.prepare(`INSERT INTO catalogue_public_media_library ${libraryColumns}
    VALUES ('bad-role', 'marketing', 'domati', 'bad.webp', 'Bad', NULL, 512, 512, ?, 'p', 'a', 'l',
      'merchant_confirmed', '2026-12-19')`).bind(sha).run()).rejects.toThrow(/CHECK/);
  await expect(db.prepare(`INSERT INTO catalogue_public_media_library_derivatives
    (asset_key, format, width, height, bytes, source_sha256, derivative_sha256)
    VALUES ('tomato', 'jpg', 240, 240, 10, ?, ?)`).bind(sha, sha).run()).rejects.toThrow(/CHECK/);
  await expect(db.prepare(`INSERT INTO catalogue_public_media_library_derivatives
    (asset_key, format, width, height, bytes, source_sha256, derivative_sha256)
    VALUES ('tomato', 'webp', 240, 240, 10, ?, 'short')`).bind(sha).run()).rejects.toThrow(/CHECK/);
  await expect(db.prepare(`INSERT INTO catalogue_public_product_media_map
    (product_id, asset_key, media_role, match_reason, assigned_on)
    VALUES ('wc:1280', 'missing-asset', 'illustrative_crop', 'test', '2026-12-19')`).run())
    .rejects.toThrow(/FOREIGN KEY/);
  await expect(db.prepare(`UPDATE catalogue_public_images SET media_role = 'illustrative_crop' WHERE image_id = 1282`).run())
    .rejects.toThrow(/CHECK/);
});

it("registers authorized cultivar photographs, packaging roles and missing-photo flags idempotently", async () => {
  const mediaDir = await mkdtemp(join(tmpdir(), "semence-p02c-media-"));
  const sourceDir = await mkdtemp(join(tmpdir(), "semence-p02c-photos-"));
  const mappedProducts = sourcedPhotos.reduce((total, photo) => total + photo.productIds.length, 0);
  const fixture = await sharp({ create: { width: 240, height: 180, channels: 3, background: "#5a7a3a" } })
    .webp({ quality: 80 }).toBuffer();
  for (const photo of sourcedPhotos) await writeFile(join(sourceDir, `${photo.key}.webp`), fixture);
  try {
    const first = await preparePhotography(db as never, {
      sourceDir, mediaDir, reportDir: null, docsFile: null, now: "2026-12-19",
    });
    expect(first.report.research.products).toBe(173);
    expect(first.report.research.sourcedAssets).toBe(sourcedPhotos.length);
    expect(first.report.research.verifiedCultivar).toBe(mappedProducts);
    expect(first.report.research.missingAuthorizedPhotograph).toBe(173 - mappedProducts);
    expect(first.report.library.verifiedCultivar).toBe(sourcedPhotos.length);
    expect(first.report.packaging).toMatchObject({
      images: 340, front: 172, back: 168, gallery: 0,
      productsWithPackaging: 172, productsWithoutPackaging: 1,
    });
    expect(first.report.rows).toHaveLength(173);
    expect(await db.prepare("SELECT coverage FROM catalogue_public_photography_status WHERE product_id = 'wc:1016'")
      .first("coverage")).toBe("verified_cultivar");
    expect(await db.prepare("SELECT coverage FROM catalogue_public_photography_status WHERE product_id = 'wc:1280'")
      .first("coverage")).toBe("verified_cultivar");
    expect(await db.prepare("SELECT asset_key FROM catalogue_public_product_media_map WHERE product_id = 'wc:1016'")
      .first("asset_key")).toBe("tomato-black-krim");
    expect(await db.prepare("SELECT asset_key FROM catalogue_public_product_media_map WHERE product_id = 'wc:1280'")
      .first("asset_key")).toBe("cucumber-gherkin");
    expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_product_media_map").first("total"))
      .toBe(mappedProducts);
    expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_media_sources WHERE rights_status <> 'requires_merchant_confirmation'").first("total"))
      .toBe(0);
    const roles = await db.prepare("SELECT position, media_role FROM catalogue_public_images WHERE product_id = 'wc:1280' ORDER BY position").all();
    expect(roles.results).toEqual([
      { position: 0, media_role: "packaging_front" },
      { position: 1, media_role: "packaging_back" },
    ]);
    expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_images WHERE position = 0 AND media_role <> 'packaging_front'").first("total")).toBe(0);
    expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_images WHERE position = 1 AND media_role <> 'packaging_back'").first("total")).toBe(0);

    const sourceRows = await db.prepare(
      `SELECT asset_key, source_file, source_sha256 FROM catalogue_public_media_library WHERE asset_role = 'verified_cultivar'`).all();
    expect(sourceRows.results).toHaveLength(sourcedPhotos.length);
    for (const row of sourceRows.results as { source_file: string; source_sha256: string }[]) {
      const bytes = await readFile(join(sourceDir, row.source_file));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(row.source_sha256);
    }
    const derivativeRows = await db.prepare(`SELECT d.asset_key, d.format, d.width, d.bytes, d.derivative_sha256
      FROM catalogue_public_media_library_derivatives d
      JOIN catalogue_public_media_library l ON l.asset_key = d.asset_key
      WHERE l.asset_role = 'verified_cultivar'`).all();
    expect(derivativeRows.results).toHaveLength(sourcedPhotos.length * 2);
    for (const row of derivativeRows.results as {
      asset_key: string; format: string; width: number; bytes: number; derivative_sha256: string;
    }[]) {
      const bytes = await readFile(join(mediaDir, `il-${row.asset_key}-${row.width}.${row.format}`));
      expect(bytes.length).toBe(row.bytes);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(row.derivative_sha256);
      expect(row.width).toBe(240);
    }

    const second = await preparePhotography(db as never, {
      sourceDir, mediaDir, reportDir: null, docsFile: null, now: "2026-12-19",
    });
    expect(second.derivativesRegistered).toBe(0);
    expect(second.report.research).toEqual(first.report.research);
    expect(second.report.packaging).toEqual(first.report.packaging);
  } finally {
    await rm(mediaDir, { recursive: true, force: true });
    await rm(sourceDir, { recursive: true, force: true });
  }
});

it("refuses missing cultivar photographs before writing mappings or derivatives", async () => {
  const emptyDir = await mkdtemp(join(tmpdir(), "semence-p02c-empty-"));
  const mediaDir = await mkdtemp(join(tmpdir(), "semence-p02c-out-"));
  try {
    const before = await db.prepare("SELECT count(*) AS total FROM catalogue_public_product_media_map").first("total");
    await expect(preparePhotography(db as never, {
      sourceDir: emptyDir, mediaDir, reportDir: null, docsFile: null,
    })).rejects.toThrow(/Missing processed cultivar photograph/);
    expect(await readdir(mediaDir)).toEqual([]);
    expect(await db.prepare("SELECT count(*) AS total FROM catalogue_public_product_media_map").first("total")).toBe(before);
  } finally {
    await rm(emptyDir, { recursive: true, force: true });
    await rm(mediaDir, { recursive: true, force: true });
  }
});

it("crops photographs to 4:3 without enlarging and generates bounded derivatives", async () => {
  const source = await sharp({ create: { width: 800, height: 500, channels: 3, background: "#446633" } }).jpeg().toBuffer();
  const cropped = await cropToFourByThree(source);
  expect(cropped.width / cropped.height).toBeCloseTo(4 / 3, 2);
  expect(cropped.width).toBeLessThanOrEqual(800);
  const generated = await imageDerivatives(cropped.data);
  expect(generated.output.every((item) => item.width <= cropped.width)).toBe(true);
  const square = await readFile(resolve("public/semence-media/tomato.webp"));
  const squareDerivatives = await imageDerivatives(square);
  expect(squareDerivatives.width).toBe(512);
  expect(squareDerivatives.height).toBe(512);
  expect(squareDerivatives.output.map((item) => [item.format, item.width, item.height])).toEqual([
    ["webp", 240, 240], ["avif", 240, 240], ["webp", 480, 480], ["avif", 480, 480],
  ]);
});
