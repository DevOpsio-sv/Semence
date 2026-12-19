# SEM-P02C — Catalogue photography acceptance record

Status: **implemented locally, stopped at the P02C visual acceptance gate**.
No deployment, remote D1/R2 resource, DNS change, redirect activation, sales flow or
P03 work was performed. The workspace still has no Git metadata.

This record replaces the earlier P02C illustrative-crop approach. Catalogue cards
and product-detail primary media now use only authorized photographs of the actual
cultivar, flower or fruit. Generic crop illustrations are no longer selected.
Supplier packaging is never the primary catalogue image; it remains in the product
gallery.

## Delivered scope

- Researched all 173 public-catalogue products individually against Wikimedia
  Commons files with documented reuse licences (CC BY, CC BY-SA, CC0, public
  domain). Seed-company websites were treated as all-rights-reserved and not used.
- Registered 80 Wikimedia Commons photographs covering **all 173** products as
  `verified_cultivar` / `local_preview_cleared`. Exact-cultivar files are used
  where they exist; remaining products use the closest matching colour, shape
  and botanical type. No empty cards or branded placeholders as primary media.
- Implemented the photographs through the existing local media pipeline
  (4:3 centre crop, WebP/AVIF derivatives, checksum registry, loopback
  `/__p02b-media` endpoint). No colour grading or appearance-changing filters.
- Catalogue cards show a verified plant/fruit photograph. Packaging is never
  primary. Original packaging remains as gallery thumbnails.
- Product JSON-LD still omits `image`. All 173 products remain local drafts.
- Stopped before P03. Nothing is ready for public indexing or production use.

## Preserved invariants

| Invariant | State |
| --- | ---: |
| Catalogue products | 173, all `publication_status = 'draft'` |
| Activation-blocked products | 173 |
| Variants / inventory movements / balances | 0 / 0 / 0 |
| Exact stock known | 0 products |
| Original packaging images | 340 (172 front, 168 back, 0 gallery) |
| Products with original packaging | 172 |
| Products without original packaging | 1 (`wc:1257`, Фасул Маркони) |
| Preserved public paths | 197 |
| Activated legacy redirects | 0 |
| Remote resources / deployments | 0 |

The 197 legacy paths remain served directly. The local preview remains restricted
to development mode, `catalogue-preview` mode and loopback host `127.0.0.1`.
No purchase, reservation, availability or add-to-cart control was introduced.

## Photography rules

`migrations/0005_catalogue_photography.sql` adds `catalogue_public_photography_status`
and allows verified cultivar assets with `local_preview_cleared` when a documented
reuse licence exists. Original packaging rows stay `requires_merchant_confirmation`.

Selector order in `app/modules/catalogue/media.ts` and `browse.server.ts`:

1. authorized verified cultivar photograph (`merchant_confirmed` or
   `local_preview_cleared`);
2. branded missing-photo fallback.

Packaging and P01 illustrative crops are never chosen as primary media. Named F1
hybrids and unnamed listings reuse the closest Commons photograph of the same
crop colour and fruit/flower type. An unrelated crop is never used.

Photographs are cropped to 4:3 from the centre only. Overlay labels, captions,
badges, watermarks and packaging artwork are not applied to catalogue photographs.
The product gallery caption states the role (`Снимка на сорта` or original
packaging) beside the image, not on it.

## Coverage result

Complete matrix: [SEMENCE_P02C_MEDIA_COVERAGE.md](SEMENCE_P02C_MEDIA_COVERAGE.md)
(173 rows). Machine-readable local copies:
`data/private/p02c/media-coverage.json` and `.csv` (gitignored).

| Measure | Count |
| --- | ---: |
| Products with verified authorized photography | 173 |
| Products internally flagged missing photography | 0 |
| Sourced Commons assets | 80 |
| Library derivatives (WebP + AVIF) | 560 |
| Products using branded fallback as primary media | 0 |
| Products using packaging as primary media | 0 |
| Products using illustrative crop as primary media | 0 |
| Products without original packaging | 1 (`wc:1257`) |
| Packaging rights pending merchant confirmation | 340 |

Shared species photographs: unnamed basil listings `wc:910` and `wc:504`; unnamed
thyme listings `wc:914` and `wc:904`. Exact-cultivar examples include Roma,
San Marzano, Black Krim, Yellow Pear, Gardener's Delight, Sugar Baby, Crimson
Sweet, Jalapeño, Saxa, Lollo Rossa, Detroit Dark Red and Golden Bantam.

`wc:1257` (Фасул Маркони 40 гр.) has no source packaging. The card and detail
use the green-bean photograph and the detail page states
`Оригиналната опаковка не е налична в източника.`

## Catalogue and detail presentation

- Cards use a 4:3 image area, equal-height rows, compact brand text, moderate
  display titles and price/pack parity. Verified photographs use `object-fit: cover`.
  Missing local derivatives use the branded fallback, not packaging.
- Display titles strip a trailing pack quantity only when it safely matches the
  structured `pack_unit`/`pack_milli` value. The original name remains in the
  `title` attribute, H1, meta title/description and Product JSON-LD.
- The product gallery shows the plant/fruit photograph first, then packaging
  front/back. Keyboard navigation (Arrow, Home, End, Enter) is unchanged.
- Product JSON-LD remains truthful: name, URL, description, brand and breadcrumbs
  only. It contains no `image`, `offers`, availability, rating, review or
  cultivation claim.

## Responsive and performance behaviour

- 320–767 px: 2 columns; 768–1023 px: 3 columns; 1024–1439 px: 3 columns with the
  desktop filter sidebar; 1440 px and above: 4 columns.
- No horizontal document overflow or clipped titles at 320/390/768/1024/1440/1920.
- Mobile filters remain usable with JavaScript disabled.
- Every catalogue image uses local AVIF/WebP `srcset`/`sizes` and the existing
  P02B derivative pipeline. No external image service, hotlink, runtime AI
  generation or remote storage call was added.
- The preview media endpoint serves only loopback requests with strict
  `il-<key>-<width>.(webp|avif)` / packaging names, GET/HEAD only, and
  noindex/no-store/nosniff headers. Traversal and unknown derivatives return 404.

## Verification

All commands were run from `C:\Users\User\Documents\REPOS\Semence`.

```powershell
npm run catalogue:photography -- prepare --local-only --fetch
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run test:e2e:p02b
npm run test:e2e:p02c
```

| Check | Result |
| --- | ---: |
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm test` | 42 passed (8 files) |
| `npm run build` | pass |
| `npm run test:e2e` | 23 passed |
| `npm run test:e2e:p02b` | 13 passed |
| `npm run test:e2e:p02c` | 15 passed |
| 173-product SSR audit | 173 verified photographs; packaging never primary |

Reproduction of the photography ingest (local D1 only):

```powershell
npm run catalogue:photography -- prepare --local-only --fetch
npm run dev -- --mode catalogue-preview --host 127.0.0.1 --port 4183 --strictPort
```

The preview media endpoint and D1 injection are active only in
`catalogue-preview` development mode on loopback. The production build and default
development mode do not inject catalogue data.

## Screenshots

Before/after evidence is preserved outside Playwright's disposable
`test-results/` directory:

- `docs/evidence/P02C/before/` — P02B baseline
- `docs/evidence/P02C/after/` — photography storefront at 320/390/768/1024/1440/1920,
  including a verified Roma listing (`shop-verified-*`) and Roma product detail

Capture command:

```powershell
$env:OUT="docs/evidence/P02C/after"; $env:BASE_URL="http://127.0.0.1:4183"; node scripts/capture-p02c.mjs
```

## Explicit gaps and deferred work

- Some named F1 hybrids reuse the closest matching Commons photograph of the same
  crop colour and fruit/flower type rather than an exact cultivar file.
- Bulgarian landraces and brand-exclusive names from GEOSEM, Florian, Opal ZI,
  Sakata, Tokita and Superior typically have no reusable official cultivar file.
- All 340 original packaging images still require merchant confirmation. Sourced
  Commons photographs are local-preview-cleared only, not production-licensed.
- Exact stock is unknown for all 173 products; no availability, checkout,
  reservation or shipping claim is exposed.
- Merchant SKU, pack, brand, cultivation and redirect decisions remain open.
- Local D1/media state is loopback development state only. No remote D1, R2,
  Worker deployment, DNS, payment, courier or production change was made.
- P03 was not started. Review and accept P02C before any deployment or P03 work.

## Main files changed or added for photography

- Data/media: `migrations/0005_catalogue_photography.sql`,
  `app/modules/catalogue/photography.ts`,
  `app/modules/catalogue/cultivar-identity.json`,
  `scripts/catalogue-photography.ts`.
- Query/UI: `app/modules/catalogue/media.ts`,
  `app/modules/catalogue/browse.server.ts`,
  `app/components/CataloguePreview.tsx`,
  `app/components/ProductGallery.tsx`,
  `app/routes/catalogue-product.tsx`,
  `app/styles/catalogue.css`.
- Tests: `tests/unit/catalogue-media-roles.test.ts`,
  `tests/integration/public-catalogue.test.ts`,
  `tests/e2e-p02c/catalogue-refinement.spec.ts`,
  `tests/e2e-p02b/catalogue.spec.ts`.
- Evidence/docs: `docs/SEMENCE_P02C_MEDIA_COVERAGE.md`,
  `docs/evidence/P02C/after/`, this record and `docs/IMPLEMENTATION_STATUS.md`.
- Local ignored state: `.wrangler/semence-p02b/` and `data/private/p02c/`.
