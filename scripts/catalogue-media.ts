import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { previewState } from "../app/modules/catalogue/public-data.ts";
import { openPreviewDatabase, type Bound, type LocalDatabase } from "./public-catalogue-db.ts";

const host = "semence.bg";
const maxBytes = 20 * 1024 * 1024;
const userAgent = "Semence-Catalog-Migration/1.0";
const allowedMime = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
} as const;
const signatures: Record<keyof typeof allowedMime, (data: Buffer) => boolean> = {
  "image/jpeg": (data) => data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  "image/png": (data) => data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (data) => data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP",
  "image/gif": (data) => ["GIF87a", "GIF89a"].includes(data.subarray(0, 6).toString()),
  "image/avif": (data) => data.subarray(4, 32).includes("ftypavif") || data.subarray(4, 32).includes("ftypavis"),
};
const widths = [240, 480, 960, 1600] as const;

type ManifestRow = {
  source_product_id: string;
  source_image_id: string;
  source_image_url: string;
  alt_text: string;
  rights_status: string;
};
type SourceRow = { image_id: number; mime: keyof typeof allowedMime; width: number; height: number; sha256: string };
type DerivativeRow = { format: "webp" | "avif"; width: number; source_sha256: string; derivative_sha256: string };

function csv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += character;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function manifest(text: string): ManifestRow[] {
  const [header, ...rows] = csv(text.replace(/^\uFEFF/, ""));
  const column = (name: string) => {
    const index = header.indexOf(name);
    if (index < 0) throw new Error(`Manifest is missing ${name}.`);
    return index;
  };
  const product = column("source_product_id");
  const image = column("source_image_id");
  const url = column("source_image_url");
  const alt = column("alt_text");
  const rights = column("rights_status");
  return rows.filter((row) => row.length > 1).map((row) => ({
    source_product_id: row[product],
    source_image_id: row[image],
    source_image_url: row[url],
    alt_text: row[alt] ?? "",
    rights_status: row[rights] ?? "",
  }));
}

function approvedUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== host || !url.pathname.startsWith("/wp-content/uploads/")) {
    throw new Error(`Unapproved image source: ${value}`);
  }
  return url;
}

function sha256(data: Buffer) {
  return createHash("sha256").update(data).digest("hex");
}

function mimeOf(value: string): keyof typeof allowedMime {
  const mime = value.split(";")[0].trim().toLocaleLowerCase();
  if (!(mime in allowedMime)) throw new Error(`Unexpected MIME type: ${value}`);
  return mime as keyof typeof allowedMime;
}

function readFileIfPresent(path: string) {
  return readFile(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
}

async function download(row: ManifestRow, sourceDirectory: string, delay: number) {
  const product = Number(row.source_product_id);
  const image = Number(row.source_image_id);
  if (!Number.isSafeInteger(product) || !Number.isSafeInteger(image)) throw new Error("Invalid manifest identifiers.");
  const url = approvedUrl(row.source_image_url);
  for (const extension of Object.values(allowedMime)) {
    const existing = await readFileIfPresent(join(sourceDirectory, `wc-${product}-${image}${extension}`));
    if (!existing) continue;
    const mime = (Object.keys(allowedMime) as (keyof typeof allowedMime)[]).find((key) => allowedMime[key] === extension)!;
    if (!signatures[mime](existing)) throw new Error(`Existing source has an invalid signature: ${image}`);
    return { data: existing, mime, url: row.source_image_url, cached: true };
  }
  const response = await fetch(url, {
    redirect: "error",
    headers: { "User-Agent": userAgent, Accept: "image/avif,image/webp,image/png,image/jpeg" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${row.source_image_url}`);
  const mime = mimeOf(response.headers.get("content-type") ?? "");
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > maxBytes) throw new Error(`File exceeds ${maxBytes} bytes: ${row.source_image_url}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (!data.length || data.length > maxBytes) throw new Error(`Empty file or size limit exceeded: ${row.source_image_url}`);
  if (!signatures[mime](data)) throw new Error(`Image signature does not match ${mime}: ${row.source_image_url}`);
  const target = join(sourceDirectory, `wc-${product}-${image}${allowedMime[mime]}`);
  const existing = await readFileIfPresent(target);
  if (existing && sha256(existing) !== sha256(data)) throw new Error(`Existing source differs; preserve it: ${target}`);
  if (!existing) await writeFile(target, data, { flag: "wx" });
  if (delay > 0) await new Promise((done) => setTimeout(done, delay));
  return { data, mime, url: row.source_image_url, cached: false };
}

async function derivatives(data: Buffer) {
  const metadata = await sharp(data).metadata();
  const sourceWidth = metadata.autoOrient?.width ?? metadata.width;
  const sourceHeight = metadata.autoOrient?.height ?? metadata.height;
  if (!sourceWidth || !sourceHeight) throw new Error("Image has no readable dimensions.");
  if (sourceWidth > 8192 || sourceHeight > 8192) throw new Error(`Image dimensions exceed limits: ${sourceWidth}x${sourceHeight}`);
  const targets: number[] = widths.filter((width) => width <= Math.min(sourceWidth, 1600));
  if (!targets.length) targets.push(Math.min(sourceWidth, 1600));
  const output: { format: "webp" | "avif"; width: number; height: number; data: Buffer }[] = [];
  for (const width of targets) {
    for (const format of ["webp", "avif"] as const) {
      const pipeline = sharp(data).rotate().resize({ width, withoutEnlargement: true });
      const { data: encoded, info } = format === "webp"
        ? await pipeline.webp({ quality: 82, effort: 4 }).toBuffer({ resolveWithObject: true })
        : await pipeline.avif({ quality: 55, effort: 3 }).toBuffer({ resolveWithObject: true });
      if (info.height > 4096) throw new Error(`Derivative height exceeds limits: ${info.width}x${info.height}`);
      output.push({ format, width: info.width, height: info.height, data: encoded });
    }
  }
  return { width: sourceWidth, height: sourceHeight, output };
}

async function register(db: LocalDatabase, imageId: number, source: SourceRow & { url: string; bytes: number; downloadedOn: string; rights: string },
  generated: { format: "webp" | "avif"; width: number; height: number; data: Buffer; sourceSha: string }[], mediaDirectory: string) {
  const existingSource = await db.prepare("SELECT * FROM catalogue_public_media_sources WHERE image_id = ?").bind(imageId).first() as
    Record<string, unknown> | null;
  const statements: Bound[] = [];
  if (existingSource) {
    if (existingSource.sha256 !== source.sha256 || existingSource.mime !== source.mime ||
      existingSource.width !== source.width || existingSource.height !== source.height) {
      throw new Error(`Source metadata changed for image ${imageId}; refusing to overwrite.`);
    }
  } else {
    statements.push(db.prepare(`INSERT INTO catalogue_public_media_sources
      (image_id, source_url, mime, width, height, bytes, sha256, downloaded_on, rights_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(imageId, source.url, source.mime, source.width, source.height,
      source.bytes, source.sha256, source.downloadedOn, source.rights));
  }
  const existing = await db.prepare("SELECT format, width, source_sha256, derivative_sha256 FROM catalogue_public_derivatives WHERE image_id = ?")
    .bind(imageId).all() as { results: DerivativeRow[] };
  for (const item of generated) {
    const digest = sha256(item.data);
    const target = join(mediaDirectory, `${imageId}-${item.width}.${item.format}`);
    const previous = await readFileIfPresent(target);
    const registered = existing.results.find((row) => row.format === item.format && row.width === item.width);
    if (registered) {
      if (registered.source_sha256 !== item.sourceSha || registered.derivative_sha256 !== digest) {
        throw new Error(`Derivative changed for image ${imageId} (${item.format} ${item.width}); refusing to overwrite.`);
      }
      if (!previous || sha256(previous) !== digest) throw new Error(`Registered derivative file is missing or differs: ${target}`);
      continue;
    }
    if (previous && sha256(previous) !== digest) throw new Error(`Unregistered derivative file differs: ${target}`);
    if (!previous) await writeFile(target, item.data, { flag: "wx" });
    statements.push(db.prepare(`INSERT INTO catalogue_public_derivatives
      (image_id, format, width, height, bytes, source_sha256, derivative_sha256)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(imageId, item.format, item.width, item.height,
      item.data.length, item.sourceSha, digest));
  }
  for (let index = 0; index < statements.length; index += 50) await db.batch(statements.slice(index, index + 50));
}

async function main() {
  const [action, input, ...options] = process.argv.slice(2);
  const localOnly = options.includes("--local-only");
  const limitAt = options.indexOf("--limit");
  const delayAt = options.indexOf("--delay");
  const limit = limitAt >= 0 ? Number(options[limitAt + 1]) : undefined;
  const delay = delayAt >= 0 ? Number(options[delayAt + 1]) : 1;
  if (!input || action !== "prepare" || !localOnly) {
    throw new Error("Usage: catalogue:media -- prepare <archive-folder> --local-only [--limit N] [--delay seconds]\n" +
      "Merchant reuse is not approved; --local-only downloads staging copies that are never committed or deployed.");
  }
  if ((limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) || !Number.isFinite(delay) || delay < 0.75) {
    throw new Error("Use a positive --limit and --delay >= 0.75.");
  }
  const rows = manifest(await readFile(join(input, "media_manifest.csv"), "utf8"));
  const selected = limit ? rows.slice(0, limit) : rows;
  const sourceDirectory = resolve("data/private/p02b/media-src");
  const mediaDirectory = resolve(previewState, "media");
  await mkdir(sourceDirectory, { recursive: true });
  await mkdir(mediaDirectory, { recursive: true });
  const platform = await openPreviewDatabase();
  const migrated = await platform.env.DB.prepare(
    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'catalogue_public_derivatives'").bind().first();
  if (!migrated) {
    await platform.dispose();
    throw new Error("Preview schema is not migrated. Run catalogue:public apply-local first (migration 0003 required).");
  }
  const failures: { image: number; error: string }[] = [];
  let downloaded = 0;
  let cached = 0;
  let derivativesWritten = 0;
  try {
    for (const [index, row] of selected.entries()) {
      const image = Number(row.source_image_id);
      try {
        if (row.rights_status !== "requires_merchant_confirmation") throw new Error(`Unexpected rights status: ${row.rights_status}`);
        const known = await platform.env.DB.prepare("SELECT 1 FROM catalogue_public_images WHERE image_id = ?").bind(image).first();
        if (!known) throw new Error(`Image ${image} is not in the imported catalogue; apply the catalogue first.`);
        const source = await download(row, sourceDirectory, delay);
        const encoded = await derivatives(source.data);
        const sourceSha = sha256(source.data);
        await register(platform.env.DB, image, {
          image_id: image, mime: source.mime, width: encoded.width, height: encoded.height, sha256: sourceSha,
          bytes: source.data.length, url: row.source_image_url, downloadedOn: new Date().toISOString().slice(0, 10),
          rights: row.rights_status,
        }, encoded.output.map((item) => ({ ...item, sourceSha })), mediaDirectory);
        derivativesWritten += encoded.output.length;
        if (source.cached) cached += 1;
        else downloaded += 1;
        process.stdout.write(`${index + 1}/${selected.length} ${image} ${source.cached ? "cached" : "downloaded"} ${encoded.width}x${encoded.height}\n`);
      } catch (error) {
        failures.push({ image, error: error instanceof Error ? error.message : String(error) });
        process.stdout.write(`${index + 1}/${selected.length} ${image} FAILED ${failures.at(-1)!.error}\n`);
      }
    }
  } finally {
    await platform.dispose();
  }
  const report = {
    snapshot: "semence.bg public catalogue",
    rights: "requires_merchant_confirmation",
    storage: "local staging only; never committed or deployed",
    observedOn: new Date().toISOString().slice(0, 10),
    selected: selected.length,
    downloaded,
    cached,
    derivatives: derivativesWritten,
    failures,
  };
  await writeFile("data/private/p02b/media-report.json", `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`media: ${selected.length} selected, ${downloaded} downloaded, ${cached} cached, ` +
    `${derivativesWritten} derivatives, ${failures.length} failures\n`);
  if (failures.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  });
}

export {
  approvedUrl as approvedMediaUrl,
  derivatives as imageDerivatives,
  manifest as parseMediaManifest,
  mimeOf as mediaMime,
  signatures as imageSignatures,
};
