# SEM-P02B — Public catalogue staging and acceptance record

Status: **implemented locally, awaiting the P02 acceptance gate**. No deployment,
remote D1/R2 resources, DNS, production change or P03 work was performed. The
repository still has no Git metadata.

## Delivered scope

- Reconciled the real 2026-12-18 public SEMENCE catalogue snapshot
  (`docs/SEMENCE_P02_PUBLIC_CATALOGUE/`) and applied it **only** to local
  staging state `.wrangler/semence-p02b` via `catalogue:public apply-local`.
- Added local media staging, validation and responsive derivative generation via
  `catalogue:media prepare ... --local-only`. Downloads are rejected without
  `--local-only` and remain outside tracked files:
  - source copies: `data/private/p02b/media-src/` (gitignored)
  - responsive files: `.wrangler/semence-p02b/media/` (gitignored)
- Connected the local preview SSR storefront to the real catalogue while keeping
  the default/P01 storefront behavior and all P00/P01/P02A tests intact.
- Preserved P00 security headers, noindex/no-store behavior, placeholder D1
  configuration and production build. No remote bindings were added or used.

## Reconciliation and data decisions

Local (gitignored) reconciliation result
(`data/private/p02b/reconciliation.json`, fingerprint
`d1e0fe7c2f4d4a89295e10260530d77066efea24ccb32aaee783a8b45024103b`):

| Measure | Expected | Reconciled |
| --- | ---: | ---: |
| Products accepted as drafts | 173 | 173 |
| Blocked products | 0 | 0 |
| Activation-blocked rows | 173 | 173 |
| Categories (17 branches) | 17 | 17 |
| Brand terms | 7 | 7 |
| Source images | 340 | 340 |
| Pack quantities known | 163 | 163 |
| Cultivation candidates | 43 | 43 |
| Real published merchant SKUs | 9 | 9 |

Local D1 after apply (storage audit passed with no errors):

- `catalogue_products`: 173, all `publication_status = 'draft'`; slugs are
  internal `wc-<source_id>`, never merchant SKUs.
- `catalogue_variants`: 0; `inventory_movements`: 0; `inventory_balances`: 0.
  Exact stock remains unknown; public `in_stock` is retained only as an
  observation and never converted into quantity, availability or sellability.
- `catalogue_public_review`: 173 rows; 9 rows preserve the published merchant
  SKU; 164 rows keep `merchant_sku = NULL`; 10 rows keep `pack_milli = NULL`;
  43 rows carry source-linked unverified cultivation candidates.
- Source identity `wc:<id>` is distinct from merchant SKU. Duplicate-like
  records remain distinct: `wc:998` (1.50 EUR) and `wc:1277` (1.60 EUR) are both
  retained; source variant terms (for example brand spellings) are not merged.
- Expected source gaps remain explicit: 164 missing merchant SKUs, 2 missing
  brand terms (`904`, `629`), 10 missing pack quantities, 1 product without an
  image (`1257`), all 173 missing exact physical stock and parcel weight.
- `catalogue_public_paths`: 197 legacy routes (173 products, 17 categories,
  7 brand terms), preserved as original percent-encoded paths without trailing
  slash in storage. Storefront links add the legacy trailing slash.
- Redirect activation is intentionally deferred: `catalogue_legacy_urls` has 0
  rows. Legacy URLs are served directly at their original paths; the dry-run
  report's `mappings` inventory records the candidate canonical target/filter
  mapping (197 entries) for later review. Nothing was redirected or deleted.

Local idempotency and rollback evidence:

- `apply-local` with the reviewed fingerprint report applied once, then returned
  `already-applied: 173 local review records (.wrangler/semence-p02b)` on retry.
- `tests/integration/public-catalogue.test.ts` proves a collision rolls back the
  entire batch (receipt, review, paths and categories all remain 0), then applies
  once, returns `already-applied` on re-apply and reports no foreign-key
  violations.
- `scripts/catalogue-media.ts` refuses to overwrite changed registered sources
  or derivatives and refuses existing mismatched local files.

## Media staging and validation

- Manifest: 340 rows, all `rights_status = requires_merchant_confirmation`.
  `media-report.json`: `selected: 340`, `downloaded: 338`, `cached: 2`,
  `derivatives: 1802`, `failures: []`.
- Source checks: HTTPS only, host allowlist `semence.bg`, path prefix
  `/wp-content/uploads/`, no redirects, byte-size limit, MIME allowlist
  (JPEG/PNG/WebP/GIF/AVIF), magic-byte signature check, sharp-readable
  dimensions and bounds, sequential rate delay (`--delay >= 0.75` by default),
  SHA-256 provenance in `catalogue_public_media_sources`.
- Derivatives: WebP (quality 82) and AVIF (quality 55) at bounded responsive
  widths (240/480/960/1600, never enlarged, height <= 4096), registered in
  `catalogue_public_derivatives` keyed by `(image_id, format, width)` with
  source and derivative checksums. Storage audit verified all 340 source files
  in `data/private/p02b/media-src/` and all 1802 derivative files in
  `.wrangler/semence-p02b/media/` against D1 row counts, byte lengths and
  SHA-256 digests.
- Preview media endpoint `/__p02b-media/`: only active in preview dev mode,
  loopback `127.0.0.1` socket and loopback Host, strict `image_id-width.(webp|avif)`
  names, GET/HEAD only, correct `image/webp` / `image/avif` content types and
  noindex/no-store/nosniff headers. Unknown, malformed, traversal and non-loopback
  requests return 404. No source URLs are rendered into HTML; no hotlinking.
- Missing source image (product `wc:1257`, Фасул Маркони 40 гр.) shows the
  branded `catalogue-photo-fallback` ("Няма снимка"); client image errors also
  fall back to the same treatment. No remote Cloudflare R2 resource was created.

## Preview storefront, SEO and safety

Preview is isolated and enabled only for development mode + `catalogue-preview`
mode + loopback host `127.0.0.1` (`workers/app.ts` injects the local D1 binding
through `preview-context.server.ts`). The production build and default dev mode
do not inject catalogue data.

- `/shop`: SSR listing with real catalogue, 12 products per page (15 pages),
  numbered/accessible pagination, search, category chips with recursive counts,
  filters for category, crop, brand, packaging unit and EUR min/max price,
  sorting (newest/name/price ascending/descending), mobile filter disclosure,
  keyboard-operable controls, invalid-price and unknown-category messages,
  no-results empty state, and URL query state that works without JavaScript.
- `/produkt/<legacy-slug>/`: SSR product detail with breadcrumb navigation,
  local responsive `<picture>` gallery (AVIF source + WebP fallback), packaging,
  brand, categories, crop/group, honest "Наличност: Не е потвърдена", no
  purchase/reservation controls, and four related products where available.
- `/magazin/.../` and `/марка/.../`: original legacy category and brand paths
  served directly as SSR archive pages with the same filters/listing.
- `/`: real catalogue counts on crop links, four newest real product cards and
  a link to `/shop`; original harvest hero and P01 sections preserved.
- SEO: unique title/meta/canonical per product and archive page (verified 173
  unique product titles and 24 unique archive titles), home/shop canonical
  `https://semence.bg/` and `https://semence.bg/shop`, self-canonical legacy
  archives/product pages without double slashes. Product JSON-LD is emitted via
  the route `meta` (`script:ld+json`) as truthful `Product` + `BreadcrumbList`
  with name, URL, description, brand only when present, and breadcrumb positions;
  it contains no `offers`, `aggregateRating`, `review`, availability,
  certification, yield or cultivation claims. No metadata or legal/merchant
  claim is fabricated.
- All HTML, dynamic data (`.data`), not-found and media responses keep the P00
  noindex/no-store/nosniff headers. Global staging remains non-indexable.
- All user-facing storefront copy remains Bulgarian (`bg-BG`), formatted with
  `bg-BG` EUR prices and Bulgarian count labels.

## Verification (final local commands)

All commands run from `C:\Users\User\Documents\REPOS\Semence` unless noted.
PowerShell 5.1 examples use `$env:...`; use UTF-8-safe stdout redirection for
reports (for example `cmd /c` or `Out-File -Encoding utf8`), not PowerShell 5.1
`>` for the dry-run JSON review file.

```powershell
npm install
npm --silent run catalogue:public -- dry-run docs/SEMENCE_P02_PUBLIC_CATALOGUE |
  Out-File -Encoding utf8 data/private/p02b/dry-run.json
npm --silent run catalogue:public -- apply-local docs/SEMENCE_P02_PUBLIC_CATALOGUE data/private/p02b/dry-run.json
npm --silent run catalogue:media -- prepare docs/SEMENCE_P02_PUBLIC_CATALOGUE --local-only --delay 0.75
npm run lint
npm run typecheck
npm test
npm run build

# Preview server (loopback only; leave running while browsing/tests target it)
npm run dev -- --mode catalogue-preview --host 127.0.0.1 --port 4183 --strictPort

# Existing P01 Playwright suite (starts its own default dev server on 4173)
$env:CI="1"; npm run test:e2e

# P02B Playwright suite (starts preview-mode server on 4184 and writes screenshots)
$env:CI="1"; $env:P02B_VISUAL="1"; npm run test:e2e:p02b
```

Results on the final working tree:

| Check | Result |
| --- | --- |
| `npm run lint` | pass (0 errors/warnings) |
| `npm run typecheck` | pass (`wrangler types`, `react-router typegen`, `tsc -b`) |
| `npm test` | 7 files, **33 tests passed** (includes 4 media validation tests, 5 unit catalogue reconciliation tests, 2 integration catalogue apply tests, original P00/P02A tests) |
| `npm run build` | pass (client + SSR Worker bundles) |
| `npm run test:e2e` | **23 passed** (existing P00/P01 suites) |
| `npm run test:e2e:p02b` | **13 passed** (SSR catalogue, search/filter/sort/pagination, legacy paths/404, JSON-LD, fallback/missing data, duplicate-like Prekos, mobile/keyboard/no-JS, 6 widths) |
| Route audit script against preview server | **PASS**: 173/173 product pages, 173 unique titles, 172 gallery images + 1 honest fallback, 17 category + 7 brand legacy pages, 24 unique archive titles, all `.data` endpoints, media endpoints, no hotlinks, no purchase controls, 404s and security headers verified |
| Storage/checksum audit | **PASS**: 340 source files and 1802 derivatives match D1 bytes/SHA-256; 197 paths; 0 redirects; 0 variants/movements; all 173 drafts |

Visual acceptance screenshots (24 files, regenerated by `P02B_VISUAL=1`, local
gitignored output `test-results/P02B-visual/`): `home`, `shop`, `category` and
`product` at **320, 390, 768, 1024, 1440 and 1920 px**. Responsive checks verify
no horizontal document overflow and that every visible `main img` completes
with non-zero natural width at all six widths.

## Explicit gaps, risks and deferred work

- Media reuse rights are still **pending merchant confirmation**
  (`requires_merchant_confirmation`). Local staging files are gitignored and
  must not be committed, deployed or treated as licensed production assets until
  approved.
- Local draft records are not a sellable catalogue: exact stock is unknown for
  all 173 products, parcel/shipment weights are absent, 164 merchant SKUs are
  missing, 10 pack quantities are missing/hold no invented value, and 43
  cultivation candidates are unverified merchant descriptions. No checkout,
  reservation, availability or cultivation claim is exposed.
- Redirect activation and canonical alias decisions remain for merchant review;
  legacy URLs are preserved and served directly with 0 activated redirects.
- Preview D1/media state is local loopback development state only. No remote D1,
  R2 bucket, Worker deployment, DNS, payment, courier or production change was
  made. The `wrangler.jsonc` D1 `database_id` remains the nil placeholder.
- Screen-reader/visual checks used Chromium Playwright and the local preview
  server; no remote browser or assistive-technology certification was run.
- P03 was not started. Do not begin P03 or deploy until this P02B record is
  reviewed and accepted.

## Main files changed or added for P02B

- Data/migration: `migrations/0003_public_media_derivatives.sql`,
  `scripts/public-snapshot.ts`, `scripts/public-catalogue-db.ts`,
  `scripts/catalogue-public.ts`, `scripts/catalogue-media.ts`,
  `scripts/serve-preview-media.ts`.
- App: `app/modules/catalogue/public-data.ts`,
  `app/modules/catalogue/preview-context.server.ts`,
  `app/modules/catalogue/browse.server.ts`,
  `app/components/CataloguePreview.tsx`, `app/styles/catalogue.css`,
  `app/components/StorefrontSections.tsx`, `app/routes/shop.tsx`,
  `app/routes/catalogue-product.tsx`, `app/routes/catalogue-archive.tsx`,
  `app/routes/home.tsx`, `app/routes.ts`, `workers/app.ts`, `vite.config.ts`.
- Tests/config: `tests/unit/public-catalogue.test.ts`,
  `tests/integration/public-catalogue.test.ts`,
  `tests/unit/catalogue-media.test.ts`, `tests/e2e-p02b/catalogue.spec.ts`,
  `playwright.p02b.config.ts`, `package.json`, `package-lock.json`.
- Local ignored evidence: `.wrangler/semence-p02b` (D1 + media derivatives),
  `data/private/p02b` (`reconciliation.json`, `media-report.json`,
  `media-src/`, run logs), `test-results/P02B-visual/`.
