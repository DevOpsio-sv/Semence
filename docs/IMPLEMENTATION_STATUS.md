# SEMENCE — Implementation status (P00)

Date: 2026-12-18
Status: P00 foundation implemented locally. No remote deployment.

## Delivered
- Cloudflare-native React Router v7 SSR baseline (Workers + static assets) running locally via Vite/Cloudflare plugin.
- Routes: `/` (Bulgarian landing), `/shop` (empty catalog shell), `/journal` (empty shell), `/garden-planner` (disabled placeholder), `/healthz` (minimal liveness), `robots.txt` (disallow all), `*` (proper 404).
- Global noindex + no-store response headers on HTML and dynamic endpoints; safe robots.txt.
- Design tokens (SEMENCE palette) and responsive mobile-first shell (header/footer/skip link/focus styles).
- Local D1 binding configured with nil UUID placeholder (not a real Cloudflare resource). No production schema.
- Isolated D1 capability probe (test-only SQL, not production schema) with passing atomicity/concurrency/dedupe tests.
- ESLint, TypeScript strict typecheck, Vitest unit+integration, Playwright smoke e2e, GitHub Actions CI.

## Verified (local)
- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm run test:unit`: 2 passed
- `npm run test:integration`: 6 passed (local Miniflare-backed D1 binding)
- `npm run test`: 8 passed total
- `npm run build`: pass
- `npm run test:e2e`: 11 passed (Playwright Chromium, SSR/nav/responsive/noindex/404/healthz)

## Not deployed / not configured
- No Cloudflare remote resources created.
- No Wrangler login/tokens.
- No DNS/domain changes.
- No staging/production environments.
- No secrets.

## Open gates / risks
- D1 probe proves behavior on local Miniflare/SQLite-backed binding only; remote D1 staging proof still required before any production commerce acceptance.
- Bespoke order/stock subsystem remains a deliberate scope change requiring gates in ADR-0003.
- Merchant/provider/legal decisions unresolved (see ADR-0003 / roadmap).
- No real catalog/content/media import.
- Git repository not initialized (docs-only workspace had no `.git`; init was not performed).

## Next milestone (proposed)
SEM-P01 - Brand/design system refinement and responsive storefront shell (approved logo/assets, richer home/catalog/journal visual system, content components), still without real commerce transactions.

## SEM-P01 — Local visual acceptance

- Status: implemented locally and approved for P02A. The workspace still has no Git metadata. The current lockfile resolves React Router and its framework package to 8.5.5; the v7 label in the historical P00 notes is inaccurate.
- The [implementation record](design-reference/P01_IMPLEMENTATION.md) maps the supplied bright-harvest reference to the responsive home, shop, journal and planner, and documents the screenshot paths and visual checks. The private prototype was inaccessible without authentication, so visual comparison used the supplied specification and assets.
- Before changes: typecheck and build passed; 8 Vitest tests and 11 Playwright tests passed. Final: `npm run lint`, `npm run typecheck`, `npm run test` (8, including 6 existing local D1 probes), `npm run build`, and `npm run test:e2e` (23 Chromium tests; 19 screenshots with `P01_VISUAL=1`) passed. The pre-existing React Router manifest-fetch messages were observed in the development server during rapid page changes; clean homepage asset loads and stable storefront route loads had no new runtime errors.
- Shop search and category links maintain SSR query state. Catalogue entries, published journal content and calculator results remain pending. The media are illustrative concepts and remain subject to public-use approval.
- Cloudflare config, CI, dependencies/lockfile, ADRs, migrations, and local D1 probes are unchanged. Existing noindex, no-store, robots, liveness and 404 responses were verified, including noindex/no-store on the new shop data response. No remote deployment, hosted CI run, Cloudflare resources, DNS or production changes.
- Proposed after approval: **SEM-P02 — Catalogue data contract, migrations and import**. Review the real export and schema, then build a validated dry run and repeatable import with reconciliation. P01 does not establish remote D1 or production commerce readiness.

## SEM-P02A — Catalogue foundation

- Status: local implementation verified, awaiting acceptance. No merchant export was available; all insertions ran only with explicitly labelled synthetic fixtures in disposable local D1 tests.
- Added one forward catalogue migration, server-only catalogue and stock services, a versioned read-only CSV validator, empty import templates, and an isolated opening import proof. No storefront, Worker, Wrangler binding or security changes.
- Local gates: lint, typecheck and production build passed. Vitest passed **9 unit tests** and **12 integration tests** (including the original six D1 probe tests). The original **23 Playwright Chromium tests** passed. Wrangler applied the migration to fresh local state and reported no pending migration on repeat; the schema-only database had zero products and zero stock movements.
- Dry run: the synthetic fixture returned exit 0 with two variant rows, one product, no errors and three expected unknown-data warnings. The blank templates returned exit 1 with `empty_catalogue`; missing command arguments returned exit 2.
- See the [v1 CSV contract](CATALOGUE_IMPORT_V1.md) and [implementation record and P02B merchant handoff](SEMENCE_P02A_IMPLEMENTATION.md). Changed exports, media verification and owner data reconciliation remain P02B work. Remote D1 and production readiness remain unverified. No remote deployment, Cloudflare resources, DNS, production or live integrations were changed.

## SEM-P02B - Public catalogue staging and preview storefront

- Status: **local staging implemented and verified, awaiting acceptance**. No deploy, remote D1/R2, DNS, production or P03 work was performed. The `wrangler.jsonc` D1 ID remains the nil placeholder.
- Reconciled the real 2026-12-18 semence.bg snapshot and applied it once to local state `.wrangler/semence-p02b`: 173 products as drafts (all activation-blocked), 17 categories, 7 brand terms, 197 preserved legacy paths, 340 images, 163 known packs, 43 unverified cultivation candidates and 9 real merchant SKUs; 164 SKUs, 10 packs, 1 image, 2 brands and all exact stock remain explicitly unknown. Re-apply returns `already-applied`.
- Added migration `0003_public_media_derivatives.sql` and local-only media pipeline with signature/MIME/dimension/checksum validation: 340 source files, 1802 WebP/AVIF derivatives, 0 failures, all rights pending (`requires_merchant_confirmation`), storage gitignored under `data/private/p02b/` and `.wrangler/semence-p02b/media`.
- Wired the preview-mode SSR storefront (loopback `127.0.0.1` only) to D1: `/shop` search/filter/sort/pagination, `/produkt/.../` gallery/details/related products, legacy `/magazin/.../` and `/марка/.../` archives, homepage counts and newest products; accessible pagination/filters/no-JS forms; truthful Product + BreadcrumbList JSON-LD without offers or ratings; all routes remain noindex/no-store; legacy URLs served directly with 0 redirects activated; no purchase/reservation controls.
- Final local gates: `npm run lint` pass; `npm run typecheck` pass; `npm test` **33 passed** (7 files); `npm run build` pass; existing `npm run test:e2e` **23 passed**; `npm run test:e2e:p02b` **13 passed**; route audit across all 173 products (173 unique titles, 172 local galleries + 1 fallback), 17 categories and 7 brands passed; storage/checksum audit passed. Screenshots: `test-results/P02B-visual/` (24 PNGs, home/shop/category/product at 320/390/768/1024/1440/1920).
- Media reuse approval, merchant SKU/stock/pack/brand reconciliation, cultivation verification, redirect activation and remote infrastructure remain open. See [implementation record and acceptance evidence](SEMENCE_P02B_IMPLEMENTATION.md).

## SEM-P02C — Authentic cultivar photography

- Status: **local implementation, stopped at the P02C visual acceptance gate**. No deploy, remote D1/R2, DNS, redirect activation, sales flow or P03 work was performed.
- Preserved P02B data/SEO/security invariants: 173 local drafts, 0 variants/movements, 340 original packaging files, 197 legacy paths served directly with 0 redirects, and loopback-only preview mode.
- Added additive migration `0005_catalogue_photography.sql`. 80 Wikimedia Commons photographs with documented reuse licences cover **all 173** products as `verified_cultivar` / `local_preview_cleared` (560 WebP/AVIF derivatives). Exact-cultivar files are used where they exist; remaining products use the closest matching colour, shape and botanical type. Packaging is never the primary catalogue image; original packaging remains in the product gallery. P01 illustrative crops are no longer selected. No AI images, text overlays or empty placeholders.
- Catalogue cards use a 4:3 verified photograph. Product JSON-LD still omits `image`. `wc:1257` has no source packaging; it uses the bean photograph plus the missing-packaging note.
- Coverage/rights matrix: [SEMENCE_P02C_MEDIA_COVERAGE.md](SEMENCE_P02C_MEDIA_COVERAGE.md) (173 products). See [implementation record](SEMENCE_P02C_IMPLEMENTATION.md).
- Merchant confirmation of Commons reuse for production, packaging rights, data reconciliation, redirects and all remote infrastructure remain open. Review/accept P02C before deployment or P03.


## SEM-P05 - Garden planner (local, incomplete acceptance evidence)

- Status: **local implementation added; stopped at acceptance gate**. No deploy, no remote Cloudflare resources, no DNS/live changes.
- P04 gap recorded: P04 journal/calendar code exists locally (migration  006_journal_calendar.sql applied to .wrangler/semence-p02b) but P04 is not acceptance-complete (missing P04 tests, e2e reruns, screenshots/evidence record, and status/record finalization). P05 did not invent journal/calendar content and does not depend on unfinished P04 routes.
- Added pure planner module pp/modules/garden-planner/planner.ts (deterministic area/dimensions equivalence, path allocation, budget minor units, explicit unknowns, no unverified cultivation candidates). Route /garden-planner now renders SSR form + result; uses only verified catalogue_cultivation_profiles rows (currently 0 in preview DB). Shows honest insufficient-verified-data result; computes gross/planting area and budget structure.
- Verification: 
pm run lint PASS; 
pm run typecheck PASS; 
pm run test PASS (9 files, 49 tests incl. 7 planner unit tests); 
pm run build PASS. E2E scripts not rerun in this pass.
- Evidence screenshots: docs/evidence/P05/planner-form-{desktop,mobile}.png, planner-result-{desktop,mobile}.png, planner-errors-{desktop,mobile}.png, planner-dimensions-budget-{desktop,mobile}.png.
- Gaps: no verified cultivation profiles in DB (0 rows), so plant/pack recommendations are intentionally unavailable; no P05 e2e/visual review beyond captures; P04 evidence still incomplete.

## SEM-P04 - Journal/calendar/content workflow (local, incomplete acceptance evidence)

- Status: **local implementation added; stopped at acceptance gate**. No deploy, no remote Cloudflare resources, no DNS/live changes.
- Added migration  006_journal_calendar.sql (journal posts, calendar entries, product relations; published calendar requires source URL + review date). Applied to .wrangler/semence-p02b.
- Public SSR routes: /journal (published list or honest empty state), /journal/:slug (published only, 404 otherwise), /calendar (published entries or honest empty state). Article JSON-LD emitted only for published article. No fabricated articles/dates/advice.
- Admin content routes (auth+CSRF+audit): /admin/content, post new/edit, calendar new/edit. Calendar publish blocked without source+review date.
- Verification: 
pm run lint PASS; 
pm run typecheck PASS; 
pm run test PASS (10 files, 51 tests); 
pm run build PASS. E2E scripts not rerun.
- Evidence: docs/evidence/P04/journal-empty-{desktop,mobile}.png, calendar-empty-{desktop,mobile}.png, dmin-content-list-{desktop,mobile}.png, dmin-article-edit-{desktop,mobile}.png.
- Gaps: full required P04 automated coverage (draft visibility/public 404 e2e, admin mutation auth/CSRF/audit integration, related-product rejection, JSON-LD truthfulness e2e) not fully implemented; no published merchant-approved content; P04 implementation record not added.

## SEM-DEV-02 — Cloudflare DEV runtime integration

- Status: **DEV runtime integration implemented**. Remote D1 `semence-dev` contains the application schema, 231 calendar tasks, 173 draft products and 17 categories. Authorized Commons photographs are stored in private R2 `semence-media-dev` and served through the Worker. Packaging images remain blocked by unresolved merchant reuse rights.
- Remote DEV catalogue preview is enabled only on `semence.vasileva-silvena.workers.dev` and gated by `/dev-access`. Local default development and unpublished production visibility rules are unchanged.
- Administrator authentication on remote DEV uses PBKDF2, secure cookies, CSRF, rate limiting and audit logging. See [SEM-DEV-02 implementation record](SEMENCE_DEV_02_IMPLEMENTATION.md).
