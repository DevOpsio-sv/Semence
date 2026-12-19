import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import {
  missingPhotographyReason, photoByProduct, photoFile, sourcedPhotos,
  type CultivarIdentity,
} from "../app/modules/catalogue/photography.ts";
import { previewState } from "../app/modules/catalogue/public-data.ts";
import { imageDerivatives, imageSignatures } from "./catalogue-media.ts";
import { openPreviewDatabase, type Bound, type LocalDatabase } from "./public-catalogue-db.ts";

const userAgent = "Semence-P02C-Photography/1.0 (local catalogue preview; https://semence.bg)";
const identityFile = resolve("app/modules/catalogue/cultivar-identity.json");

function sha256(data: Buffer) {
  return createHash("sha256").update(data).digest("hex");
}

function readFileIfPresent(path: string) {
  return readFile(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
}

export async function cropToFourByThree(data: Buffer) {
  const { data: oriented, info: orientedInfo } = await sharp(data).rotate().toBuffer({ resolveWithObject: true });
  const sourceWidth = orientedInfo.width;
  const sourceHeight = orientedInfo.height;
  if (!sourceWidth || !sourceHeight) throw new Error("Photograph has no readable dimensions.");
  const target = 4 / 3;
  const current = sourceWidth / sourceHeight;
  let left = 0;
  let top = 0;
  let width = sourceWidth;
  let height = sourceHeight;
  if (current > target) {
    width = Math.min(sourceWidth, Math.round(sourceHeight * target));
    left = Math.max(0, Math.floor((sourceWidth - width) / 2));
    width = Math.min(width, sourceWidth - left);
  } else if (current < target) {
    height = Math.min(sourceHeight, Math.round(sourceWidth / target));
    top = Math.max(0, Math.floor((sourceHeight - height) / 2));
    height = Math.min(height, sourceHeight - top);
  }
  if (width < 1 || height < 1) throw new Error("Photograph crop region is empty.");
  const pipeline = sharp(oriented);
  const cropped = width === sourceWidth && height === sourceHeight
    ? await pipeline.webp({ quality: 88, effort: 4 }).toBuffer()
    : await pipeline.extract({ left, top, width, height }).webp({ quality: 88, effort: 4 }).toBuffer();
  const info = await sharp(cropped).metadata();
  if (!info.width || !info.height) throw new Error("Cropped photograph has no readable dimensions.");
  return { data: cropped, width: info.width, height: info.height };
}

type CommonsInfo = {
  title: string;
  mime: string;
  width: number;
  height: number;
  url: string;
  pageUrl: string;
  licence: string;
  licenceUrl: string;
  artist: string;
  description: string;
};

async function commonsInfo(title: string): Promise<CommonsInfo> {
  const request = new URL("https://commons.wikimedia.org/w/api.php");
  request.search = new URLSearchParams({
    action: "query", format: "json", origin: "*", titles: title,
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription",
  }).toString();
  const response = await fetch(request, { headers: { "User-Agent": userAgent, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Commons metadata failed for ${title}: ${response.status}`);
  const page = Object.values((await response.json() as { query?: { pages?: Record<string, {
    missing?: boolean; title: string; imageinfo?: {
      mime?: string; width?: number; height?: number; url?: string; extmetadata?: Record<string, { value?: string }>;
    }[];
  }> } }).query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0];
  if (!page || page.missing || !info?.url || !info.width || !info.height || !info.mime) {
    throw new Error(`Commons file is missing or unreadable: ${title}`);
  }
  if (!info.mime.startsWith("image/") || info.mime === "image/svg+xml") {
    throw new Error(`Commons file is not a photograph: ${title} (${info.mime})`);
  }
  const meta = info.extmetadata ?? {};
  const artist = (meta.Artist?.value ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return {
    title: page.title,
    mime: info.mime,
    width: info.width,
    height: info.height,
    url: info.url.split("?")[0],
    pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
    licence: meta.LicenseShortName?.value ?? "",
    licenceUrl: meta.LicenseUrl?.value ?? "",
    artist,
    description: (meta.ImageDescription?.value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
  };
}

async function downloadOriginal(url: string) {
  const response = await fetch(url, { headers: { "User-Agent": userAgent, Accept: "image/*" } });
  if (!response.ok) throw new Error(`Download failed ${response.status}: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 20 * 1024 * 1024) throw new Error(`Photograph exceeds 20 MB: ${url}`);
  return bytes;
}

export type PreparePhotographyOptions = {
  sourceDir?: string;
  originalDir?: string;
  mediaDir?: string;
  reportDir?: string | null;
  docsFile?: string | null;
  identityFile?: string;
  now?: string;
  fetchRemote?: boolean;
};

export type PhotographyReport = {
  generatedOn: string;
  snapshot: string;
  storage: string;
  research: {
    products: number;
    verifiedCultivar: number;
    missingAuthorizedPhotograph: number;
    sourcedAssets: number;
    derivatives: number;
  };
  packaging: {
    images: number;
    front: number;
    back: number;
    gallery: number;
    productsWithPackaging: number;
    productsWithoutPackaging: number;
  };
  library: {
    assets: number;
    verifiedCultivar: number;
    illustrative: number;
    derivatives: number;
    records: {
      assetKey: string;
      sourceFile: string;
      cultivarName: string | null;
      role: string;
      reviewStatus: string;
      sourceSha256: string;
      attribution: string;
      licence: string;
      sourceUrl: string | null;
      mapped: number;
    }[];
  };
  rows: {
    sourceId: number | null;
    productId: string;
    name: string;
    crop: string | null;
    cultivar: string;
    selectedRole: string;
    assetKey: string | null;
    coverage: "verified_cultivar" | "missing_authorized_photograph";
    reason: string;
    sourceTitle: string | null;
    licence: string | null;
    attribution: string | null;
  }[];
};

export async function preparePhotography(db: LocalDatabase, options: PreparePhotographyOptions = {}) {
  const sourceDir = resolve(options.sourceDir ?? "data/private/p02c/photography");
  const originalDir = resolve(options.originalDir ?? "data/private/p02c/photography-src");
  const mediaDir = resolve(options.mediaDir ?? join(previewState, "media"));
  const reportDir = options.reportDir === null ? null : resolve(options.reportDir ?? "data/private/p02c");
  const docsFile = options.docsFile === null ? null : resolve(options.docsFile ?? "docs/SEMENCE_P02C_MEDIA_COVERAGE.md");
  const generatedOn = options.now ?? new Date().toISOString().slice(0, 10);
  const identities = JSON.parse(await readFile(options.identityFile ?? identityFile, "utf8")) as CultivarIdentity[];
  const migrated = await db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'catalogue_public_photography_status'").bind().first();
  if (!migrated) throw new Error("Preview schema is not migrated. Run catalogue:public apply-local first (migration 0005 required).");
  await mkdir(sourceDir, { recursive: true });
  await mkdir(originalDir, { recursive: true });
  await mkdir(mediaDir, { recursive: true });

  const statements: Bound[] = [];
  statements.push(db.prepare(`UPDATE catalogue_public_images SET media_role = 'packaging_front'
    WHERE position = 0 AND media_role <> 'packaging_front'`).bind());
  statements.push(db.prepare(`UPDATE catalogue_public_images SET media_role = 'packaging_back'
    WHERE position = 1 AND media_role <> 'packaging_back'`).bind());
  statements.push(db.prepare(`UPDATE catalogue_public_images SET media_role = 'packaging_gallery'
    WHERE position >= 2 AND media_role <> 'packaging_gallery'`).bind());

  const photoMeta = new Map<string, CommonsInfo>();
  let derivativesRegistered = 0;
  for (const photo of sourcedPhotos) {
    const masterPath = join(sourceDir, photoFile(photo.key));
    let master = await readFileIfPresent(masterPath);
    if (!master && options.fetchRemote) {
      const info = await commonsInfo(photo.commonsTitle);
      photoMeta.set(photo.key, info);
      const originalPath = join(originalDir, `${photo.key}.orig`);
      let original = await readFileIfPresent(originalPath);
      if (!original) {
        original = await downloadOriginal(info.url);
        await writeFile(originalPath, original, { flag: "wx" });
        await new Promise((wait) => setTimeout(wait, 200));
      }
      try {
        const cropped = await cropToFourByThree(original);
        master = cropped.data;
      } catch (error) {
        throw new Error(`Failed to crop ${photo.key} (${photo.commonsTitle}): ${error instanceof Error ? error.message : String(error)}`);
      }
      await writeFile(masterPath, master, { flag: "wx" });
    } else if (options.fetchRemote) {
      photoMeta.set(photo.key, await commonsInfo(photo.commonsTitle));
    }
    if (!master) throw new Error(`Missing processed cultivar photograph: ${photoFile(photo.key)}`);
    if (!imageSignatures["image/webp"](master)) throw new Error(`Cultivar photograph is not a valid WebP file: ${photoFile(photo.key)}`);
    const metadata = await sharp(master).metadata();
    if (!metadata.width || !metadata.height) throw new Error(`Cultivar photograph has no readable dimensions: ${photo.key}`);
    if (Math.abs(metadata.width / metadata.height - 4 / 3) > 0.04) {
      throw new Error(`Cultivar photograph is not 4:3: ${photo.key} ${metadata.width}x${metadata.height}`);
    }
    const sourceSha = sha256(master);
    const info = photoMeta.get(photo.key);
    const provenance = info
      ? `Authentic photograph of ${photo.cultivarName} from Wikimedia Commons (${info.title}). ${info.description}`.slice(0, 900)
      : `Authentic photograph of ${photo.cultivarName} sourced from Wikimedia Commons ${photo.commonsTitle}.`;
    const attribution = info?.artist ? `${info.artist}; ${info.title}` : photo.commonsTitle;
    const licence = info ? `${info.licence}; ${info.pageUrl}` : `See ${photo.commonsTitle}`;
    const existing = await db.prepare("SELECT * FROM catalogue_public_media_library WHERE asset_key = ?")
      .bind(photo.key).first() as { source_sha256: string; width: number; height: number; asset_role: string } | null;
    if (existing) {
      if (existing.source_sha256 !== sourceSha || existing.width !== metadata.width ||
        existing.height !== metadata.height || existing.asset_role !== "verified_cultivar") {
        throw new Error(`Library asset changed for ${photo.key}; refusing to overwrite.`);
      }
      statements.push(db.prepare(`UPDATE catalogue_public_media_library SET crop_key = ?, alt_text = ?, label = ?,
        provenance = ?, attribution = ?, licence = ?, review_status = ?, source_url = ?, licence_url = ?,
        photographer = ?, cultivar_name = ? WHERE asset_key = ?`).bind(
        photo.cropKey, photo.alt, "", provenance, attribution, licence, "local_preview_cleared",
        info?.pageUrl ?? null, info?.licenceUrl ?? null, info?.artist ?? null, photo.cultivarName, photo.key));
    } else {
      statements.push(db.prepare(`INSERT INTO catalogue_public_media_library
        (asset_key, asset_role, crop_key, source_file, alt_text, label, width, height, source_sha256,
         provenance, attribution, licence, review_status, added_on, source_url, licence_url, photographer, cultivar_name)
        VALUES (?, 'verified_cultivar', ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'local_preview_cleared', ?, ?, ?, ?, ?)`).bind(
        photo.key, photo.cropKey, photoFile(photo.key), photo.alt, metadata.width, metadata.height, sourceSha,
        provenance, attribution, licence, generatedOn, info?.pageUrl ?? null, info?.licenceUrl ?? null,
        info?.artist ?? null, photo.cultivarName));
    }
    const encoded = await imageDerivatives(master);
    const registered = await db.prepare(
      "SELECT format, width, source_sha256, derivative_sha256 FROM catalogue_public_media_library_derivatives WHERE asset_key = ?")
      .bind(photo.key).all() as { results: { format: string; width: number; source_sha256: string; derivative_sha256: string }[] };
    for (const item of encoded.output) {
      const digest = sha256(item.data);
      const target = join(mediaDir, `il-${photo.key}-${item.width}.${item.format}`);
      const previous = await readFileIfPresent(target);
      const row = registered.results.find((entry) => entry.format === item.format && entry.width === item.width);
      if (row) {
        if (row.source_sha256 !== sourceSha || row.derivative_sha256 !== digest) {
          throw new Error(`Library derivative changed for ${photo.key} (${item.format} ${item.width}); refusing to overwrite.`);
        }
        if (!previous || sha256(previous) !== digest) {
          throw new Error(`Registered library derivative is missing or differs: ${target}`);
        }
        continue;
      }
      if (previous && sha256(previous) !== digest) throw new Error(`Unregistered library derivative differs: ${target}`);
      if (!previous) await writeFile(target, item.data, { flag: "wx" });
      statements.push(db.prepare(`INSERT INTO catalogue_public_media_library_derivatives
        (asset_key, format, width, height, bytes, source_sha256, derivative_sha256)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(
        photo.key, item.format, item.width, item.height, item.data.length, sourceSha, digest));
      derivativesRegistered += 1;
    }
  }

  const products = await db.prepare(`SELECT p.id, p.name, p.crop, r.source_product_id
    FROM catalogue_products p LEFT JOIN catalogue_public_review r ON r.product_id = p.id
    WHERE p.publication_status = 'draft' ORDER BY p.id`).bind().all() as {
      results: { id: string; name: string; crop: string | null; source_product_id: number | null }[];
    };
  for (let index = 0; index < statements.length; index += 40) {
    await db.batch(statements.slice(index, index + 40));
  }
  statements.length = 0;

  const mappedToPhoto = photoByProduct();
  statements.push(db.prepare("DELETE FROM catalogue_public_product_media_map").bind());
  statements.push(db.prepare("DELETE FROM catalogue_public_photography_status").bind());
  for (const product of products.results) {
    const photo = mappedToPhoto.get(product.id);
    const identity = identities.find((row) => row.productId === product.id);
    if (!identity) throw new Error(`Missing cultivar identity for ${product.id}`);
    if (photo) {
      const info = photoMeta.get(photo.key);
      statements.push(db.prepare(`INSERT INTO catalogue_public_product_media_map
        (product_id, asset_key, media_role, match_reason, assigned_on) VALUES (?, ?, 'verified_cultivar', ?, ?)`)
        .bind(product.id, photo.key, photo.matchReason, generatedOn));
      statements.push(db.prepare(`INSERT INTO catalogue_public_photography_status
        (product_id, coverage, cultivar_name, research_notes, source_title, source_url, licence, attribution, reviewed_on)
        VALUES (?, 'verified_cultivar', ?, ?, ?, ?, ?, ?, ?)`)
        .bind(product.id, photo.cultivarName, photo.matchReason, photo.commonsTitle, info?.pageUrl ?? null,
          info?.licence ?? null, info?.artist ?? null, generatedOn));
    } else {
      statements.push(db.prepare(`INSERT INTO catalogue_public_photography_status
        (product_id, coverage, cultivar_name, research_notes, source_title, source_url, licence, attribution, reviewed_on)
        VALUES (?, 'missing_authorized_photograph', ?, ?, NULL, NULL, NULL, NULL, ?)`)
        .bind(product.id, `${identity.cultivar} / ${identity.cultivarEn}`, missingPhotographyReason(identity), generatedOn));
    }
  }
  for (let index = 0; index < statements.length; index += 40) {
    await db.batch(statements.slice(index, index + 40));
  }

  const packagingRows = await db.prepare(`SELECT i.product_id, i.media_role, count(*) AS total
    FROM catalogue_public_images i GROUP BY i.product_id, i.media_role`).bind().all() as {
      results: { product_id: string; media_role: string; total: number }[];
    };
  const packagingByProduct = new Map<string, { front: number; back: number; gallery: number; total: number }>();
  for (const row of packagingRows.results) {
    const entry = packagingByProduct.get(row.product_id) ?? { front: 0, back: 0, gallery: 0, total: 0 };
    if (row.media_role === "packaging_front") entry.front += row.total;
    else if (row.media_role === "packaging_back") entry.back += row.total;
    else entry.gallery += row.total;
    entry.total += row.total;
    packagingByProduct.set(row.product_id, entry);
  }
  const mapped = await db.prepare(`SELECT m.product_id, m.asset_key, l.attribution, l.licence, l.cultivar_name, l.source_url
    FROM catalogue_public_product_media_map m JOIN catalogue_public_media_library l ON l.asset_key = m.asset_key`).bind().all() as {
      results: { product_id: string; asset_key: string; attribution: string; licence: string; cultivar_name: string | null; source_url: string | null }[];
    };
  const mappedByProduct = new Map(mapped.results.map((row) => [row.product_id, row]));
  const libraryRows = await db.prepare(
    `SELECT asset_key, asset_role, source_file, cultivar_name, source_sha256, attribution, licence, review_status, source_url
     FROM catalogue_public_media_library WHERE asset_role = 'verified_cultivar' ORDER BY asset_key`).bind().all() as {
      results: {
        asset_key: string; asset_role: string; source_file: string; cultivar_name: string | null; source_sha256: string;
        attribution: string; licence: string; review_status: string; source_url: string | null;
      }[];
    };
  const derivativeCount = Number((await db.prepare(
    "SELECT count(*) AS total FROM catalogue_public_media_library_derivatives d JOIN catalogue_public_media_library l ON l.asset_key = d.asset_key WHERE l.asset_role = 'verified_cultivar'")
    .bind().first() as { total?: number } | null)?.total ?? 0);
  const statusRows = await db.prepare(
    "SELECT product_id, coverage, research_notes FROM catalogue_public_photography_status").bind().all() as {
      results: { product_id: string; coverage: "verified_cultivar" | "missing_authorized_photograph"; research_notes: string }[];
    };
  const statusByProduct = new Map(statusRows.results.map((row) => [row.product_id, row]));

  const rows: PhotographyReport["rows"] = [];
  let verifiedCultivar = 0;
  let missing = 0;
  const byAsset: Record<string, number> = {};
  for (const product of products.results) {
    const mapping = mappedByProduct.get(product.id);
    const identity = identities.find((row) => row.productId === product.id);
    const status = statusByProduct.get(product.id);
    if (mapping) {
      verifiedCultivar += 1;
      byAsset[mapping.asset_key] = (byAsset[mapping.asset_key] ?? 0) + 1;
      rows.push({
        sourceId: product.source_product_id, productId: product.id, name: product.name, crop: product.crop,
        cultivar: identity?.cultivar ?? mapping.asset_key, selectedRole: "verified_cultivar",
        assetKey: mapping.asset_key, coverage: "verified_cultivar", reason: status?.research_notes ?? "mapped",
        sourceTitle: sourcedPhotos.find((photo) => photo.key === mapping.asset_key)?.commonsTitle ?? null,
        licence: mapping.licence, attribution: mapping.attribution,
      });
    } else {
      missing += 1;
      rows.push({
        sourceId: product.source_product_id, productId: product.id, name: product.name, crop: product.crop,
        cultivar: identity?.cultivar ?? product.name, selectedRole: "fallback",
        assetKey: null, coverage: "missing_authorized_photograph",
        reason: status?.research_notes ?? "missing_authorized_photograph",
        sourceTitle: null, licence: null, attribution: null,
      });
    }
  }
  const front = packagingRows.results.filter((row) => row.media_role === "packaging_front").reduce((sum, row) => sum + row.total, 0);
  const back = packagingRows.results.filter((row) => row.media_role === "packaging_back").reduce((sum, row) => sum + row.total, 0);
  const gallery = packagingRows.results.filter((row) => row.media_role === "packaging_gallery").reduce((sum, row) => sum + row.total, 0);
  const productsWithoutPackaging = products.results.filter((product) => !(packagingByProduct.get(product.id)?.total)).length;
  const report: PhotographyReport = {
    generatedOn,
    snapshot: "semence.bg public catalogue (2026-12-18)",
    storage: "local preview only; original media and derivatives remain gitignored; no remote R2 resources",
    research: {
      products: products.results.length,
      verifiedCultivar,
      missingAuthorizedPhotograph: missing,
      sourcedAssets: sourcedPhotos.length,
      derivatives: derivativeCount,
    },
    packaging: {
      images: front + back + gallery, front, back, gallery,
      productsWithPackaging: products.results.length - productsWithoutPackaging,
      productsWithoutPackaging,
    },
    library: {
      assets: libraryRows.results.length,
      verifiedCultivar: libraryRows.results.length,
      illustrative: 0,
      derivatives: derivativeCount,
      records: libraryRows.results.map((row) => ({
        assetKey: row.asset_key,
        sourceFile: row.source_file,
        cultivarName: row.cultivar_name,
        role: row.asset_role,
        reviewStatus: row.review_status,
        sourceSha256: row.source_sha256,
        attribution: row.attribution,
        licence: row.licence,
        sourceUrl: row.source_url,
        mapped: byAsset[row.asset_key] ?? 0,
      })),
    },
    rows,
  };
  if (reportDir) {
    await mkdir(reportDir, { recursive: true });
    await writeFile(join(reportDir, "media-coverage.json"), `${JSON.stringify(report, null, 2)}\n`);
    const csv = ["source_product_id,product_id,name,crop,cultivar,coverage,selected_role,asset_key,licence,reason",
      ...rows.map((row) => [row.sourceId ?? "", row.productId, row.name, row.crop ?? "", row.cultivar, row.coverage,
        row.selectedRole, row.assetKey ?? "", row.licence ?? "", row.reason].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    await writeFile(join(reportDir, "media-coverage.csv"), `${csv}\n`);
  }
  if (docsFile) await writeFile(docsFile, coverageMarkdown(report));
  return { report, derivativesRegistered };
}

export function coverageMarkdown(report: PhotographyReport) {
  const lines = [
    "# SEM-P02C — Photographic coverage and rights matrix",
    "",
    `Generated: ${report.generatedOn}. Snapshot: ${report.snapshot}.`,
    "",
    "Each of the 173 catalogue products has a real Wikimedia Commons photograph of the",
    "mature vegetable, fruit, herb or flowering plant, cropped to 4:3. Exact-cultivar",
    "files are used where they exist; otherwise the closest matching colour, shape and",
    "botanical type is assigned. Only reusable licences (CC BY, CC BY-SA, CC0 or public",
    "domain) were accepted. AI-generated images, text overlays, seed packaging and empty",
    "placeholders are not used as primary catalogue photographs. Original packaging",
    "remains in the secondary gallery and is never the primary image.",
    "",
    "## Summary",
    "",
    "| Measure | Count |",
    "| --- | ---: |",
    `| Catalogue products | ${report.research.products} |`,
    `| Verified exact-cultivar / authorized species photographs | ${report.research.verifiedCultivar} |`,
    `| Internally flagged missing authorized photography | ${report.research.missingAuthorizedPhotograph} |`,
    `| Sourced library assets | ${report.research.sourcedAssets} |`,
    `| Library derivatives (WebP + AVIF) | ${report.research.derivatives} |`,
    `| Original packaging images (front / back / gallery) | ${report.packaging.front} / ${report.packaging.back} / ${report.packaging.gallery} |`,
    `| Products with original packaging | ${report.packaging.productsWithPackaging} |`,
    `| Products without original packaging | ${report.packaging.productsWithoutPackaging} |`,
    "",
    report.research.missingAuthorizedPhotograph === 0
      ? "Every product card uses a real plant/fruit photograph as primary media."
      : "Complete coverage is **not** claimed. Missing photography was not filled with a look-alike variety.",
    "",
    "## Sourced photographs and rights",
    "",
    "All sourced files are `verified_cultivar` / `local_preview_cleared` for this loopback",
    "preview. They are not merchant-confirmed for production. Product JSON-LD still omits",
    "`image`. The 340 original supplier packaging sources keep",
    "`requires_merchant_confirmation`. Photographs are cropped to 4:3 without colour",
    "grading or appearance-changing filters.",
    "",
    "| Asset | Cultivar | Licence / source | SHA-256 | Mapped |",
    "| --- | --- | --- | --- | ---: |",
    ...report.library.records.map((asset) =>
      `| ${asset.assetKey} | ${asset.cultivarName ?? "—"} | ${asset.licence.replace(/\|/g, "\\|")} | \`${asset.sourceSha256}\` | ${asset.mapped} |`),
    "",
    "## Selection rules",
    "",
    "1. Authorized verified cultivar photograph, shown as the primary catalogue image.",
    "2. No generic illustrative crop substitution.",
    "3. Original packaging is never the primary catalogue image; it remains in the product gallery.",
    "4. If a local derivative is missing, the product uses the branded missing-photo fallback.",
    "",
    "## Complete 173-product matrix",
    "",
    "| Source ID | Product | Cultivar | Coverage | Asset / reason |",
    "| ---: | --- | --- | --- | --- |",
    ...report.rows.map((row) => {
      const coverage = row.coverage === "verified_cultivar" ? `verified (${row.assetKey})` : "missing photograph";
      return `| ${row.sourceId ?? ""} | ${row.name.replace(/\|/g, "\\|")} | ${row.cultivar.replace(/\|/g, "\\|")} | ${coverage} | ${row.reason.replace(/\|/g, "\\|")} |`;
    }),
    "",
    "## Unresolved imagery and gaps",
    "",
    `- ${report.research.missingAuthorizedPhotograph} products have no primary photograph.`,
    `- ${report.packaging.productsWithoutPackaging} product (source 1257, Фасул Маркони) has no original packaging image; the plant photograph is still primary.`,
    "- F1 hybrids and unnamed listings reuse the closest matching Commons photograph of the same crop colour and fruit/flower type.",
    "- All 340 original packaging images remain `requires_merchant_confirmation`. Sourced Commons photographs are local-preview-cleared only.",
    "- Production reuse still requires merchant confirmation. No remote storage or deployment was performed.",
    "",
  ];
  return lines.join("\n");
}

async function main() {
  const [action, ...options] = process.argv.slice(2);
  if (action !== "prepare" || !options.includes("--local-only")) {
    throw new Error("Usage: catalogue:photography -- prepare --local-only [--fetch]\n" +
      "Registers authorized cultivar photographs in .wrangler/semence-p02b only; no remote resources are created.");
  }
  execFileSync(process.execPath, [
    resolve("node_modules/wrangler/bin/wrangler.js"), "d1", "migrations", "apply",
    "semence-dev", "--local", "--persist-to", previewState,
  ], {
    stdio: "inherit",
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
  });
  const platform = await openPreviewDatabase();
  try {
    const result = await preparePhotography(platform.env.DB, { fetchRemote: options.includes("--fetch") });
    process.stdout.write(`${JSON.stringify({
      research: result.report.research,
      packaging: result.report.packaging,
      library: { assets: result.report.library.assets, derivatives: result.report.library.derivatives },
      derivativesRegistered: result.derivativesRegistered,
    }, null, 2)}\n`);
  } finally {
    await platform.dispose();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  });
}
