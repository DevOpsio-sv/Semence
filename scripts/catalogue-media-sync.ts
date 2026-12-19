import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { previewState } from "../app/modules/catalogue/public-data.ts";
import { openPreviewDatabase, openRemoteDevDatabase, type LocalDatabase } from "./public-catalogue-db.ts";
import { assertRemoteDevIdentity, parseTarget } from "./dev-target.ts";

const mediaDir = resolve(previewState, "media");
const maxBytes = 2 * 1024 * 1024;
const libraryName = /^il-[a-z0-9]+(?:-[a-z0-9]+)*-[1-9]\d{0,3}\.(webp|avif)$/;
const packagingName = /^[1-9]\d{0,9}-[1-9]\d{0,3}\.(webp|avif)$/;

function sha256(data: Buffer) {
  return createHash("sha256").update(data).digest("hex");
}

function signatureOk(name: string, data: Buffer) {
  if (name.endsWith(".webp")) return data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP";
  if (name.endsWith(".avif")) return data.subarray(4, 32).includes("ftypavif") || data.subarray(4, 32).includes("ftypavis");
  return false;
}

async function copyTable(source: LocalDatabase, target: LocalDatabase, table: string, columns: string[]) {
  const { results } = await source.prepare(`SELECT ${columns.join(", ")} FROM ${table}`).bind().all();
  if (!results.length) return 0;
  const width = columns.length;
  const perStatement = Math.max(1, Math.floor(90 / width));
  for (let index = 0; index < results.length; index += perStatement) {
    const batch = results.slice(index, index + perStatement);
    const values = batch.map(() => `(${Array(width).fill("?").join(",")})`).join(",");
    const binds = batch.flatMap((row) => columns.map((column) => row[column] ?? null));
    await target.batch([target.prepare(`INSERT OR IGNORE INTO ${table} (${columns.join(", ")}) VALUES ${values}`).bind(...binds)]);
  }
  return results.length;
}

async function syncPhotographyMetadata(local: LocalDatabase, remote: LocalDatabase) {
  const library = await copyTable(local, remote, "catalogue_public_media_library", [
    "asset_key", "asset_role", "crop_key", "source_file", "alt_text", "label", "width", "height", "source_sha256",
    "provenance", "attribution", "licence", "review_status", "added_on", "source_url", "licence_url", "photographer", "cultivar_name",
  ]);
  const derivatives = await copyTable(local, remote, "catalogue_public_media_library_derivatives", [
    "asset_key", "format", "width", "height", "bytes", "source_sha256", "derivative_sha256",
  ]);
  const map = await copyTable(local, remote, "catalogue_public_product_media_map", [
    "product_id", "asset_key", "media_role", "match_reason", "assigned_on",
  ]);
  const status = await copyTable(local, remote, "catalogue_public_photography_status", [
    "product_id", "coverage", "cultivar_name", "research_notes", "source_title", "source_url", "licence", "attribution", "reviewed_on",
  ]);
  const roles = await local.prepare("SELECT image_id, media_role FROM catalogue_public_images").bind().all() as {
    results: { image_id: number; media_role: string }[];
  };
  for (const row of roles.results) {
    await remote.batch([remote.prepare("UPDATE catalogue_public_images SET media_role = ? WHERE image_id = ?")
      .bind(row.media_role, row.image_id)]);
  }
  return { library, derivatives, map, status, roles: roles.results.length };
}

async function main() {
  const targetAt = process.argv.indexOf("--target");
  const target = parseTarget(targetAt >= 0 ? process.argv[targetAt + 1] : undefined);
  const dryRun = process.argv.includes("--dry-run");
  if (target !== "remote-dev") throw new Error("Media synchronization currently writes only to --target remote-dev.");
  assertRemoteDevIdentity();

  const local = await openPreviewDatabase();
  const remote = await openRemoteDevDatabase();
  try {
    const products = await remote.env.DB.prepare("SELECT COUNT(*) AS total FROM catalogue_products").bind().first() as { total: number } | null;
    if ((products?.total ?? 0) !== 173) throw new Error("Remote DEV catalogue must contain 173 products before media sync.");

    const files = await readdir(mediaDir);
    const authorized: string[] = [];
    const blocked: { file: string; reason: string }[] = [];
    const missing: string[] = [];
    for (const file of files) {
      if (packagingName.test(file)) {
        blocked.push({ file, reason: "requires_merchant_confirmation" });
        continue;
      }
      if (!libraryName.test(file)) continue;
      const data = await readFile(join(mediaDir, file));
      if (!data.length || data.length > maxBytes || !signatureOk(file, data)) {
        missing.push(file);
        continue;
      }
      authorized.push(file);
    }

    const expected = await local.env.DB.prepare(`
      SELECT d.asset_key, d.format, d.width, d.derivative_sha256
      FROM catalogue_public_media_library_derivatives d
      JOIN catalogue_public_media_library l ON l.asset_key = d.asset_key
      WHERE l.asset_role = 'verified_cultivar'
        AND l.review_status IN ('merchant_confirmed', 'local_preview_cleared')
    `).bind().all() as { results: { asset_key: string; format: string; width: number; derivative_sha256: string }[] };

    const expectedFiles = expected.results.map((row) => `il-${row.asset_key}-${row.width}.${row.format}`);
    for (const file of expectedFiles) {
      if (!authorized.includes(file) && !missing.includes(file)) missing.push(file);
    }

    let uploaded = 0;
    let skipped = 0;
    if (!dryRun) {
      const metadata = await syncPhotographyMetadata(local.env.DB, remote.env.DB);
      process.stdout.write(`photography metadata: ${JSON.stringify(metadata)}\n`);
      const allowed = new Set(expectedFiles);
      for (const file of authorized.filter((name) => allowed.has(name))) {
        const path = join(mediaDir, file);
        const data = await readFile(path);
        const row = expected.results.find((entry) => `il-${entry.asset_key}-${entry.width}.${entry.format}` === file);
        if (row && sha256(data) !== row.derivative_sha256) {
          throw new Error(`Checksum mismatch for ${file}`);
        }
        const existing = await remote.env.MEDIA.head(file);
        if (existing) {
          skipped += 1;
          continue;
        }
        await remote.env.MEDIA.put(file, data, {
          httpMetadata: { contentType: file.endsWith(".avif") ? "image/avif" : "image/webp" },
        });
        uploaded += 1;
        if (uploaded % 40 === 0) process.stdout.write(`uploaded ${uploaded}\n`);
      }
    }

    const report = {
      target: "remote-dev",
      bucket: "semence-media-dev",
      dryRun,
      authorized: authorized.length,
      uploaded,
      skipped,
      missing,
      blockedPackaging: blocked.length,
      blockedReason: "Original packaging images remain requires_merchant_confirmation and were not uploaded.",
    };
    await writeFile("data/private/p02b/remote-media-sync.json", `${JSON.stringify(report, null, 2)}\n`);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (missing.length) process.exitCode = 1;
  } finally {
    await local.dispose();
    await remote.dispose();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
});
