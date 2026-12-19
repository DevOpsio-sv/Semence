// SEM-P02C rendered-image audit.
// Requires a running catalogue-preview server, e.g.:
//   npm run dev -- --mode catalogue-preview --host 127.0.0.1 --port 4186 --strictPort
//   $env:BASE="http://127.0.0.1:4186"; node scripts/audit-p02c-images.mjs
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import sharp from "sharp";

const BASE = (process.env.BASE ?? "http://127.0.0.1:4186").replace(/\/$/, "");
const OUT = process.env.OUT ?? "docs/evidence/P02C/image-audit.json";
const WORKERS = Number(process.env.WORKERS ?? 3);

function parseCandidates(srcset, src) {
  const out = [];
  if (srcset) {
    for (const part of srcset.split(",")) {
      const bits = part.trim().split(/\s+/);
      if (!bits[0]) continue;
      const url = new URL(bits[0], BASE).href;
      const descriptor = bits[1] ?? "";
      const width = /^(\d+)w$/.exec(descriptor);
      out.push({ url, descriptor, declaredWidth: width ? Number(width[1]) : null });
    }
  }
  if (src) out.push({ url: new URL(src, BASE).href, descriptor: "", declaredWidth: null });
  return out;
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });

const referenced = new Map(); // url -> { url, pages:Set, descriptors:Set, declaredWidths:Set }
const rendered = new Map(); // url -> { pages:Set, naturalWidths:Set, naturalHeights:Set, alts:Set }
const failures = [];
const productResults = [];
const listingResults = [];
const manifestConsole = [];

function noteRef(candidate, pagePath) {
  const entry = referenced.get(candidate.url) ?? { url: candidate.url, pages: new Set(), descriptors: new Set(), declaredWidths: new Set(), expectedMimes: new Set() };
  entry.pages.add(pagePath);
  if (candidate.descriptor) entry.descriptors.add(candidate.descriptor);
  if (candidate.declaredWidth) entry.declaredWidths.add(candidate.declaredWidth);
  if (candidate.expectedMime) entry.expectedMimes.add(candidate.expectedMime);
  referenced.set(candidate.url, entry);
}

async function settlePage(page) {
  await page.evaluate(async () => {
    for (const img of document.images) img.loading = "eager";
    await Promise.all(
      [...document.images].map(
        (img) => img.decode().catch(() => undefined),
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
}

async function readImages(page) {
  return page.evaluate(() => {
    return [...document.images].map((img) => {
      const rect = img.getBoundingClientRect();
      const card = img.closest(".catalogue-photo");
      const gallery = img.closest(".catalogue-gallery-shell");
      const figure = img.closest("figure");
      const link = img.closest("a");
      const picture = img.closest("picture");
      return {
        currentSrc: img.currentSrc,
        sources: [...(picture?.querySelectorAll("source") ?? [])].map((s) => ({
          srcset: s.getAttribute("srcset"),
          type: s.getAttribute("type"),
          media: s.getAttribute("media"),
        })),
        src: img.getAttribute("src"),
        srcset: img.getAttribute("srcset"),
        sizes: img.getAttribute("sizes"),
        alt: img.getAttribute("alt"),
        widthAttr: img.getAttribute("width"),
        heightAttr: img.getAttribute("height"),
        loading: img.getAttribute("loading"),
        fetchPriority: img.getAttribute("fetchpriority"),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        displayedWidth: Math.round(rect.width),
        displayedHeight: Math.round(rect.height),
        visible: rect.width > 0 && rect.height > 0,
        role: card?.getAttribute("data-role") ?? null,
        context: gallery ? "gallery" : card ? "card" : "other",
        figureClass: figure?.className ?? null,
        labelText: card?.querySelector(".catalogue-mobile-filters") ? null : (card?.querySelector(".catalogue-photo-label")?.textContent ?? null),
        caption: gallery?.querySelector(".catalogue-gallery-caption")?.textContent?.replace(/\s+/g, " ").trim() ?? null,
        href: link?.getAttribute("href") ?? null,
      };
    });
  });
}

async function auditPage(page, pagePath, kind) {
  const consoleErrors = [];
  const pageErrors = [];
  const onConsole = (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (/manifest patches|Failed to fetch/i.test(text)) manifestConsole.push({ page: pagePath, text: text.slice(0, 200) });
    else consoleErrors.push(text);
  };
  const onPageError = (err) => pageErrors.push(String(err).slice(0, 800));
  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  let status = null;
  try {
    const res = await page.goto(BASE + pagePath, { waitUntil: "load", timeout: 45000 });
    status = res?.status() ?? null;
    // Let client hydration finish before changing loading attributes for the
    // eager-decode pass; mutating them earlier produces audit-induced warnings.
    await page.waitForTimeout(900);
    await settlePage(page);
    const images = await readImages(page);
    for (const img of images) {
      if (img.currentSrc) noteRef({ url: img.currentSrc, descriptor: "", declaredWidth: null }, pagePath);
      for (const source of img.sources ?? []) {
        for (const candidate of parseCandidates(source.srcset, null)) {
          noteRef({ ...candidate, expectedMime: source.type ?? null }, pagePath);
        }
      }
      if (img.srcset || img.src) {
        for (const candidate of parseCandidates(img.srcset, img.src)) noteRef(candidate, pagePath);
      }
      const bad = [];
      if (!img.currentSrc) bad.push("no-currentSrc");
      if (!img.complete) bad.push("not-complete");
      if (!img.naturalWidth || !img.naturalHeight) bad.push("natural-size-zero");
      if (!img.visible) bad.push("zero-display-size");
      if (!img.widthAttr || !img.heightAttr) bad.push("missing-intrinsic-attrs");
      if (img.alt === null) bad.push("missing-alt-attribute");
      if (!img.alt && img.currentSrc && img.currentSrc.includes("/__p02b-media/")) bad.push("empty-alt-product-image");
      if (img.currentSrc && !img.currentSrc.startsWith(BASE)) bad.push("external-url");
      if (img.currentSrc) {
        const entry = rendered.get(img.currentSrc) ?? { pages: new Set(), naturalWidths: new Set(), naturalHeights: new Set(), alts: new Set() };
        entry.pages.add(pagePath);
        entry.naturalWidths.add(img.naturalWidth);
        entry.naturalHeights.add(img.naturalHeight);
        entry.alts.add(img.alt);
        rendered.set(img.currentSrc, entry);
      }
      if (bad.length) failures.push({ page: pagePath, kind, url: img.currentSrc || img.src, bad, alt: img.alt });
    }
    const summary = {
      page: pagePath,
      httpStatus: status,
      images: images.length,
      visibleImages: images.filter((i) => i.visible).length,
      naturalSizes: [...new Set(images.map((i) => `${i.naturalWidth}x${i.naturalHeight}`))],
      roles: [...new Set(images.map((i) => i.role).filter(Boolean))],
      contexts: images.reduce((acc, i) => ((acc[i.context] = (acc[i.context] ?? 0) + 1), acc), {}),
      currentSrcs: [...new Set(images.map((i) => i.currentSrc))],
      galleryMain: images.find((i) => i.context === "gallery" && i.figureClass?.includes("catalogue-gallery-main"))
        ? {
            src: images.find((i) => i.context === "gallery" && i.figureClass?.includes("catalogue-gallery-main")).currentSrc,
            natural: `${images.find((i) => i.context === "gallery" && i.figureClass?.includes("catalogue-gallery-main")).naturalWidth}x${images.find((i) => i.context === "gallery" && i.figureClass?.includes("catalogue-gallery-main")).naturalHeight}`,
            caption: images.find((i) => i.context === "gallery" && i.figureClass?.includes("catalogue-gallery-main")).caption,
          }
        : null,
      thumbnails: images.filter((i) => i.context === "gallery" && !i.figureClass?.includes("catalogue-gallery-main")).length,
      illustrationLabels: images.filter((i) => i.labelText && i.labelText.includes("Илюстративна")).length,
      captions: [...new Set(images.map((i) => i.caption).filter(Boolean))],
      consoleErrors,
      pageErrors,
    };
    if (kind === "home" || kind.startsWith("shop") || kind === "category") listingResults.push(summary);
    else productResults.push(summary);
    if (status !== 200) failures.push({ page: pagePath, kind, httpStatus: status });
    if (consoleErrors.length) failures.push({ page: pagePath, kind, consoleErrors });
    if (pageErrors.length) failures.push({ page: pagePath, kind, pageErrors });
    return summary;
  } catch (err) {
    failures.push({ page: pagePath, kind, error: String(err).slice(0, 400) });
    productResults.push({ page: pagePath, httpStatus: status, error: String(err).slice(0, 300) });
    return null;
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
  }
}

// --- Listing pages (shop, category, home) ---
const first = await context.newPage();
await first.goto(BASE + "/shop", { waitUntil: "load", timeout: 45000 });
const productPaths = new Set();
let pageCount = 1;
for (let pageNo = 1; pageNo <= 60; pageNo += 1) {
  const res = await first.goto(`${BASE}/shop?page=${pageNo}`, { waitUntil: "load", timeout: 45000 });
  if (!res || res.status() !== 200) break;
  const hrefs = await first.evaluate(() => [...document.querySelectorAll("a.catalogue-card")].map((a) => a.getAttribute("href")));
  if (!hrefs.length) break;
  for (const href of hrefs) if (href?.startsWith("/produkt/")) productPaths.add(href.split("#")[0]);
  pageCount = pageNo;
  if (hrefs.length < 12) break;
}
await first.close();
const paths = [...productPaths].sort();

// --- Listing page audits (one sample per layout surface) ---
const listingPages = [
  ["/", "home"],
  ["/shop", "shop"],
  ["/shop?category=domati", "category"],
  ["/shop?q=%D0%B4%D0%BE%D0%BC%D0%B0%D1%82", "shop-search"],
];
const listingPagesAll = [...listingPages];
for (let pageNo = 2; pageNo <= pageCount; pageNo += 1) listingPagesAll.push([`/shop?page=${pageNo}`, "shop"]);

async function runQueue(items, fn, size) {
  let idx = 0;
  const workers = Array.from({ length: size }, async () => {
    while (idx < items.length) {
      const item = items[idx];
      idx += 1;
      await fn(item);
    }
  });
  await Promise.all(workers);
}

const listingWorkerCount = Math.min(WORKERS, listingPagesAll.length);
let listingIdx = 0;
await Promise.all(
  Array.from({ length: listingWorkerCount }, async () => {
    const page = await context.newPage();
    while (listingIdx < listingPagesAll.length) {
      const [p, kind] = listingPagesAll[listingIdx];
      listingIdx += 1;
      await auditPage(page, p, kind);
    }
    await page.close();
  }),
);

// --- All 173 product pages ---
let done = 0;
await runQueue(
  paths,
  async (p) => {
    const page = await context.newPage();
    await auditPage(page, p, "product");
    await page.close();
    done += 1;
    if (done % 20 === 0) process.stderr.write(`audited ${done}/${paths.length} product pages\n`);
  },
  WORKERS,
);

// --- HTTP + decode verification of every referenced image URL ---
const request = context.request;
const images = [];
const badHttp = [];
let totalBytes = 0;
const mimeByFormat = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", gif: "image/gif", svg: "image/svg+xml" };
function normalizedFormat(meta, contentType) {
  if (!meta) return null;
  // libvips reports AVIF as HEIF container; normalize using the served MIME.
  if (meta.format === "heif" && contentType === "image/avif") return "avif";
  return meta.format;
}

await runQueue(
  [...referenced.keys()],
  async (url) => {
    const ref = referenced.get(url);
    const renderedInfo = rendered.get(url);
    let res;
    let buf;
    let status = null;
    let contentType = null;
    try {
      res = await request.get(url, { timeout: 30000 });
      status = res.status();
      contentType = res.headers()["content-type"] ?? "";
      buf = await res.body();
    } catch (err) {
      badHttp.push({ url, error: String(err).slice(0, 200) });
      return;
    }
    const sha256 = createHash("sha256").update(buf).digest("hex");
    let meta = null;
    try {
      meta = await sharp(buf).metadata();
    } catch (err) {
      badHttp.push({ url, status, contentType, decodeError: String(err).slice(0, 200) });
    }
    totalBytes += buf.length;
    const record = {
      url,
      localOnly: url.startsWith(BASE),
      status,
      contentType,
      bytes: buf.length,
      sha256,
      format: normalizedFormat(meta, contentType),
      width: meta?.width ?? null,
      height: meta?.height ?? null,
      rendered: Boolean(renderedInfo),
      renderedNaturalWidths: renderedInfo ? [...renderedInfo.naturalWidths] : [],
      renderedNaturalHeights: renderedInfo ? [...renderedInfo.naturalHeights] : [],
      declaredWidths: [...ref.declaredWidths],
      expectedMimes: [...ref.expectedMimes],
      descriptors: [...ref.descriptors],
      pages: ref.pages.size,
      samplePage: [...ref.pages][0],
    };
    images.push(record);
    const bad = [];
    if (status !== 200) bad.push(`status:${status}`);
    if (!contentType.startsWith("image/")) bad.push(`content-type:${contentType}`);
    if (!meta) bad.push("decode-failed");
    else {
      const mime = contentType.split(";")[0].trim();
      if (mimeByFormat[normalizedFormat(meta, mime)] !== mime) bad.push(`mime-mismatch:${normalizedFormat(meta, mime)}/${contentType}`);
      for (const expected of ref.expectedMimes) if (expected !== mime) bad.push(`source-type-mismatch:${expected}/${contentType}`);
    }
    for (const dw of ref.declaredWidths) if (meta && meta.width !== dw) bad.push(`declared-width:${dw}-actual:${meta.width}`);
    // Note: img.naturalWidth is density-corrected by the browser when w descriptors are used,
    // so only the decoded file width (sharp) is compared to the declared width descriptor.
    if (bad.length) badHttp.push({ url, bad, status, contentType, format: normalizedFormat(meta, contentType), width: meta?.width, height: meta?.height });
  },
  Math.max(4, WORKERS * 2),
);

images.sort((a, b) => a.url.localeCompare(b.url));

const byFormat = {};
const byType = {};
const byWidth = {};
for (const img of images) {
  byFormat[img.format ?? "unknown"] = (byFormat[img.format ?? "unknown"] ?? 0) + 1;
  const kind = img.url.includes("/__p02b-media/")
    ? img.url.includes("/il-") ? `library-${img.rendered ? "rendered" : "candidate"}-${img.format}` : `packaging-${img.rendered ? "rendered" : "candidate"}-${img.format}`
    : "site-static";
  byType[kind] = (byType[kind] ?? 0) + 1;
  byWidth[img.width ?? "unknown"] = (byWidth[img.width ?? "unknown"] ?? 0) + 1;
}

const external = images.filter((i) => !i.localOnly).map((i) => i.url);
const notRendered = images.filter((i) => !i.rendered).map((i) => i.url);

const report = {
  generatedAt: new Date().toISOString(),
  base: BASE,
  productCount: paths.length,
  shopPages: pageCount,
  listingPagesAudited: listingResults.length,
  productPagesAudited: productResults.length,
  summary: {
    renderedImagesObserved: rendered.size,
    renderedUrls: rendered.size,
    referencedUniqueImageUrls: referenced.size,
    verifiedImageUrls: images.length,
    totalVerifiedBytes: totalBytes,
    byFormat,
    bySourceType: byType,
    byPixelWidth: byWidth,
    productPagesWithHttp200: productResults.filter((p) => p.httpStatus === 200).length,
    listingPagesWithHttp200: listingResults.filter((p) => p.httpStatus === 200).length,
    consoleErrorsNonManifest: failures.filter((f) => f.consoleErrors).length,
    manifestPatchMessagesIgnored: manifestConsole.length,
    renderedImageElements: [...productResults, ...listingResults].reduce((n, p) => n + (p.images ?? 0), 0),
    productPagesWithoutGalleryMain: productResults.filter((p) => p.page?.startsWith("/produkt/") && !p.galleryMain).length,
    pageErrors: failures.filter((f) => f.pageErrors).length,
    failures: failures.length,
    badImages: badHttp.length,
    externalImages: external.length,
    candidatesNotSelectedAt1440Dpr1: notRendered.length,
  },
  failures,
  badImages: badHttp,
  externalImages: external,
  candidatesNotSelectedAt1440Dpr1Sample: notRendered.slice(0, 30),
  manifestConsoleWarnings: manifestConsole.slice(0, 20),
  listingResults,
  productResults,
  images,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
process.stdout.write(JSON.stringify(report.summary, null, 2) + "\n");
if (failures.length || badHttp.length) {
  process.stderr.write("FAILURES SAMPLE\n" + JSON.stringify([...failures, ...badHttp].slice(0, 10), null, 2) + "\n");
  process.exitCode = 1;
}
await browser.close();
