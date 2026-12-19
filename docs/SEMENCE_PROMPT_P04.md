# SEM-P04 — Journal, seasonal calendar, and related products
Execution prompt | Local P03 admin foundation present | Scope: content workflow, SSR journal, Bulgaria seasonal calendar, related products

You are the principal product designer, editorial-systems engineer and full-stack React Router/Cloudflare engineer for SEMENCE, a Bulgarian seed and gardening knowledge brand. Implement P04 directly in the existing repository. The goal is a real local journal and calendar workflow with honest empty states, not fabricated horticulture content and not a generic CMS demo.

P04 is the roadmap milestone **Journal/calendar**: SSR articles, taxonomy, publish workflow, related product selection, editorial validation. Gate: vetted launch content and truthful schema. Merchant-approved launch copy may be missing; in that case ship the working workflow plus clearly unpublished or empty public states. Do not invent articles, sowing dates, reviews, or cultivar advice to fill the UI.

## 0. Read and establish the baseline before acting
- Read AGENTS.md if present, README.md, docs/PROJECT_CHARTER.md, ADR-0001/0002/0003, DATA_CONTRACT.md, CATALOGUE_IMPORT_V1.md, CHECKOUT_INTEGRATION.md, RELEASE_PLAN.md, ENVIRONMENTS.md, IMPLEMENTATION_STATUS.md, SEMENCE_CLOUDFLARE_ROADMAP.md, SEMENCE_P02B_IMPLEMENTATION.md, SEMENCE_P02C_IMPLEMENTATION.md, SEMENCE_P02C_MEDIA_COVERAGE.md, and docs/design-reference/SEMENCE_DESIGN_SPEC.md plus asset-manifest.json. Treat actual existing files as authoritative, not this prompt or any prior chat report alone.
- Inspect git status if a repository exists, uncommitted files, lockfile, `app/routes.ts`, current route modules, admin modules, D1 migrations, tests, CI, security headers, and local Wrangler/Vite preview wiring. Confirm the current lint/typecheck/test/build baseline as practical before changes. Identify breakages unrelated to P04; do not silently rewrite architecture to resolve them.
- Expected current storefront, to be verified: `/journal` is still an unpublished-topics shell in `app/routes/journal.tsx`. Header already links `/journal`. `/garden-planner` is still a labelled inactive preview; leave planner calculation to P05. Catalogue preview uses 173 local draft products, P02C photography, unknown exact stock, and 43 source-linked unverified `cultivation_candidate` JSON rows in `catalogue_public_review`. Verified cultivation lives only in `catalogue_cultivation_profiles` and requires a source URL plus `verified_on`. Seed counts are never inferred from pack weight.
- Expected current admin, to be verified: P03 is a **local admin foundation**, not full P03 acceptance. It currently covers login, session, CSRF, audit, dashboard, product list/edit, and inventory ledger actions. There is no content/article admin. Dashboard copy already mentions future modules including content, calendar and planner. Local-only auth may be enabled through gitignored `.dev.vars`. Worker env is not the same as shell env. Admin pages must render as React Router route components; do not return raw HTML as loader data in a way that leaves the admin UI absent from the document.
- Local preview currently used for catalogue/admin review: `catalogue-preview` mode, loopback host, existing P02C local D1/media state `.wrangler/semence-p02b`. A server may already be running at `http://127.0.0.1:4187/`. If that process is already running, **do not kill it**. Reuse it for review, or start another documented loopback port if a restart is required for code reload. Never bind preview admin to a public interface.
- Two migration files currently share the `0005_` prefix: `migrations/0005_admin_foundation.sql` and `migrations/0005_catalogue_photography.sql`. Inspect `migrations/` and use the next unused numeric prefix. Do not rename or rewrite already-applied migrations. Apply new migrations only to the correct local persist directory.
- No resetting, deleting, overwriting unrelated local/uncommitted work, dependency upgrades/churn, remote setup, live changes or Git push. If there is no Git repo, report and continue safely; do not create or commit one without developer approval. Preserve P00–P03 foundation, D1 probes, security headers, catalogue honesty, local-only Wrangler configuration, lockfile and previous ADRs. Do not modify commerce/platform ADR status.

## 1. Product scope
Implement a local, merchant-operable content system and public reading surfaces.

Public:
1. Keep `/journal`. Replace the unpublished-topics shell with an SSR journal index. If no article is published, show an honest empty state. Do not present the current illustrative topics as published guides.
2. Add SSR article pages for published articles only, with stable slugs, title, body, author, reviewer when present, source attribution, updated date, taxonomy, and related products.
3. Add a real seasonal calendar page. Design spec deferred a calendar route until P04. Use `/calendar` only after the page actually works. Link it from journal, home and footer only after it exists. Do not add a header link to an unimplemented route.
4. Seasonal calendar for Bulgaria may use a month / crop / task structure as UI. Do not invent sowing dates, frost claims, succession rules, or cultivar advice. Publish a calendar entry only with a cited source and review date. Otherwise keep the entry unpublished or explicitly unknown.
5. Related products must reference real catalogue records already in local D1. Do not invent SKU, price, stock, pack quantity, brand, or availability. Unknown stock stays unknown. Draft catalogue products remain draft; do not publish products as a side effect of relating them to an article.

Admin, because P03 did not deliver article editing:
6. Extend the existing authenticated admin with content screens so a merchant can create, edit, review and publish a representative draft article, and manage calendar entries and related-product links. Reuse the current session, CSRF, role and audit foundation. Unauthorized requests must be denied. Record content mutations in the audit log.
7. Draft articles and unpublished calendar entries must be invisible on public routes, including direct slug URLs, JSON-LD, home modules and related-product blocks.

Editorial rules:
8. No bulk AI articles, imaginary reviews, fake authors, or unpublished topics presented as live guides. P01 illustrative journal images may remain decorative only when labelled as illustration, never as documentary proof of a published article.
9. If merchant-approved launch copy is absent, do not fabricate Bulgarian horticulture text to satisfy the “vetted launch content” gate. Document the content gap. A clearly labelled local fixture article is allowed only in isolated tests or an explicitly marked local preview fixture, never as public merchant content.
10. Article and calendar copy, when present, must be Bulgarian, readable, and attributable. Unknown facts stay unknown.

## 2. Architecture and implementation details
- Add a real `app/modules/content` (or equivalent) with server-only repositories/services and route modules that do not orchestrate SQL in the UI layer. Create directories only when implemented.
- Add one reviewed forward D1 migration with foreign keys, uniqueness, CHECK constraints and indexes. Logical entities, not a frozen schema: articles, article taxonomy/terms, article-term links, calendar entries, article-product relations, and any review/publish metadata required for author, reviewer, source URL or citation, `updated_at`, and publication status. Use parameterized statements. Do not weaken catalogue, inventory or admin constraints.
- Publication status must be explicit (`draft` / `published` / `archived` or an equally strict set). Public loaders return published rows only. Admin loaders may return drafts after authentication.
- Related-product links must fail closed: unknown product IDs are rejected; archived or missing products are not shown as shoppable recommendations.
- Calendar entries need month (1–12), a crop or topic label, a task label, optional related product, source/citation, review date, and publication status. A month grid with no published entries is an honest empty calendar, not a reason to invent tasks.
- Keep existing public URLs: `/`, `/shop`, `/produkt/:slug`, `/journal`, `/garden-planner`, `/healthz`, `robots.txt`, legacy catalogue archives, admin routes, and 404. Add `/journal/:slug` or an equivalent stable article path. Add `/calendar` only as a working page. Update `app/modules/catalogue/import/validate.ts` protected paths if a new public route would otherwise be treated as a legacy catalogue path.
- Follow the approved visual identity in `docs/design-reference/SEMENCE_DESIGN_SPEC.md`: existing tokens, Lora/Manrope, mobile-first layout, 16px body, 44px controls, visible focus, skip link, no horizontal overflow. Reuse storefront components. Do not introduce a second UI library, external fonts, analytics, or generated hero imagery.
- Admin content screens should match the current admin implementation style after inspection. Prefer accessible forms, labelled errors, and CSRF on every mutation. Do not expose password hashes, session secrets, or `.dev.vars` values in HTML, logs or docs.
- SSR first: journal index, article, and calendar H1/copy/navigation must be present in server-rendered HTML without JS. Proper titles and descriptions. Truthful `Article` and `BreadcrumbList` JSON-LD only for published pages and only for facts visible on the page. No fake ratings, no Offer markup, no unpublished article schema. Keep local/preview `noindex`, `no-store`, robots disallow-all, and existing security headers. Do not enable indexing.
- Home journal section currently says topics are in preparation and no articles are published. After P04, show published articles when they exist; otherwise keep an honest empty/preparation state. Do not keep claiming that no articles exist if published rows are rendered, and do not claim published articles when none exist.
- Preserve catalogue-preview honesty: 173 products remain local drafts unless a later approved publication workflow says otherwise. P04 does not activate redirects, checkout, reservations, or cultivation claims.

## 3. Out of scope and guardrails
- Do not implement P05 planner calculation, cart, checkout, payments, Speedy, customer accounts, order admin, or production SEO indexing.
- Do not treat unverified `cultivation_candidate` JSON as published growing advice, calendar dates, or related-product facts.
- Do not deploy, run Wrangler login, create remote D1/R2, change DNS, or modify live `semence.bg`.
- Do not import private customer data, paste secrets into Git, or commit `.dev.vars`, `.wrangler` state, or `data/private`.
- Do not wholesale-refactor P00–P03. Preserve `/healthz`, `/robots.txt`, 404, catalogue routes, admin auth, inventory ledger, tests, CI, and security headers. Fix only issues caused by P04.
- Do not claim merchant editorial approval, agronomist review, production readiness, or field Core Web Vitals.
- Update `docs/IMPLEMENTATION_STATUS.md` with accurate P04 results and unresolved limitations. Add a brief P04 implementation record. Do not rewrite historic ADRs or change business/legal approvals.

## 4. Verification — acceptance criteria
Before reporting completion, run the actual existing scripts:
- `npm run lint`
- `npm run typecheck`
- `npm run test` (preserve original D1 probe, catalogue, and existing unit/integration tests)
- `npm run build`
- `npm run test:e2e` and any existing P02B/P02C e2e scripts that still apply
Use actual script names. Never claim a script ran if it does not exist. Add focused tests; do not weaken existing assertions to pass.

Required automated coverage:
- Unit/integration: draft articles and unpublished calendar entries are not publicly readable; publish/unpublish changes public visibility; related-product links reject unknown IDs; admin content mutations require auth and CSRF; audit rows are written; calendar publish requires source and review date; JSON-LD is omitted or truthful.
- Playwright: SSR HTML for `/journal` and `/calendar`; article route 404 or unpublished handling for drafts; navigation from home/journal; admin content screens redirect when logged out; authenticated merchant can open the content list. Keep noindex, 404 and `/healthz` checks.

VISUAL VERIFICATION IS REQUIRED:
- Capture local Playwright screenshots at 390 and 1440 CSS px of `/journal`, one article page if a published or explicitly labelled local fixture exists, `/calendar`, admin content list, and admin article edit. Also capture the honest empty journal/calendar states if that is the real public result.
- Review screenshots visually. Fix overflow, contrast, heading hierarchy, empty-state honesty, and mobile navigation issues, then re-capture. Store artifacts under `docs/evidence/P04/` or the existing project evidence location and report exact paths.
- Check keyboard access, labelled form errors, no broken links, no leaked secrets, and no new runtime console errors. If a browser tool is unavailable, report the blocked checks and do not call P04 complete.

Local review:
- Prefer the already running catalogue-preview server if it is healthy. If you must start one: `npm run dev -- --mode catalogue-preview --host 127.0.0.1 --port 4187 --strictPort`, unless 4187 is occupied by the kept-running process, in which case reuse it or choose another documented loopback port. Do not kill a user-kept server.
- Apply new migrations to the same local persist directory the preview server uses, currently `.wrangler/semence-p02b`, after confirming that is still the active state path.
- `/healthz` remains 200. Unauthenticated `/admin` remains denied. Public journal/calendar remain noindex/no-store.

## 5. Deliver actual result
Return a concise technical report: baseline discovery, changed files, schema, admin/public routes, editorial honesty decisions, actual commands and pass/fail/skipped outcomes, screenshot paths, remaining content gaps, and the next proposed P05 garden planner **without implementing P05**.

State explicitly that nothing was deployed and no remote resources were created. Stop at the local P04 acceptance gate and await approval.

Execute the implementation, not another design proposal. Preserve the working catalogue preview and P03 admin foundation. Make the journal and calendar real, local, and honest.
