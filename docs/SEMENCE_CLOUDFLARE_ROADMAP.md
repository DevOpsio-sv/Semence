# SEMENCE — Cloudflare-native implementation roadmap
Version 1.0 | 2026-12-18 | Proposed technical baseline for merchant approval

## 0. Objective and decision
Create a new Bulgarian mobile-first specialist seed store and knowledge hub on Cloudflare. Do not copy the existing shop's interface or alter its live site during development. Preserve real merchant records, brand-approved media, existing valuable SEO URLs, and commercial continuity.

The existing docs-only project contains PROJECT_CHARTER, ADR-0001, ADR-0002, DATA_CONTRACT, CHECKOUT_INTEGRATION, OWNER_REQUEST, RELEASE_PLAN. Read them. The original WooCommerce-first recommendation is superseded **as a proposed architecture direction** by the explicit Cloudflare hosting requirement. The custom order/inventory module is a material change to the original prohibition on building a commerce engine: document this as a conditional choice, not a fully validated decision. Never build payment acquiring, card collection or courier infrastructure. Confirm business and operator fit and transaction correctness before promoting the architecture to accepted production status.

Recommended architecture: one React Router SSR application on Cloudflare Workers with static assets, TypeScript, Vite, Tailwind or equivalent minimal token-driven CSS; D1 relational data, R2 private/public separated media, Cloudflare Access for back office plus application authorization, Queues and Cron only when needed. Use vendor-supported integrations. D1 is adequate to evaluate for a small store, not proof of correct commerce behavior. D1 commits batches atomically; interactive BEGIN/COMMIT isn't supported through bindings. Prove concurrent checkout/stock and atomic rollback before accepting the commerce model. Postgres via Hyperdrive or a mature headless commerce engine is the fallback if correctness, cost, operator workflow, or auditability cannot be proven. No multi-tenant SaaS prematurely; separate deployments, identities, databases, buckets, and credentials per merchant. No Kubernetes/microservices.

### Architectural boundaries
- app/routes: SSR pages, resource handlers, HTTP validation, no direct database/provider orchestration.
- app/components and app/styles: design system, accessible layout, mobile navigation, responsive images.
- app/modules/catalog, inventory, pricing, cart, orders, payments, shipping, content, garden-planner, admin, seo, notifications: explicit ownership, server-only application services/repositories and pure domain logic; create directories incrementally when implemented.
- migrations: reviewed forward SQL migrations with indexes/constraints and deployment impact. Use parameterized D1 statements. Drizzle optional only after testing generated SQL and supported D1 transaction behavior.
- scripts: import/validation, local bootstrap, backup/recovery, operational utilities, as needed.
- tests: unit, D1 integration, Playwright, provider contract and staging tests.
- docs: preserve original documents; append new ADR, environment/runbook, security decisions and test evidence. Do not rewrite historic ADRs silently.
- infra: Wrangler declarative configuration as source of truth; Terraform for shared Cloudflare resources when justified after resource model and state ownership review. No duplicate controllers of same resource.

## 1. Platform constraints and security
- Local: no live merchant files, network credentials or Cloudflare deployment; local D1 and labeled fixtures. Staging and production use different Workers, D1 databases, R2 buckets, secrets, payment/courier accounts or test credentials, and queue namespaces. No production resource IDs in local config. Remote creation requires owner approval.
- Request creation of D1 EU jurisdiction at resource creation; this only constrains DB persistence/execution, not all Worker/telemetry processing. Review actual flows, retention, agreements, and privacy needs with merchant. No unsupported assurances of GDPR compliance.
- Healthy public routes may be cached; cart, checkout, admin, account, callback, personal/order status and quote responses must be private/no-store. Never cache authenticated HTML across users.
- Secrets in Worker secrets or approved CI secret store; dev local secret files ignored. Use least privilege, Cloudflare Access policy and validated identity assertion (issuer/audience/signature) plus app-level authorization. Cloudflare Access alone does not replace authorization. MFA. Avoid exposing origin or bypass paths.
- Guest cart/checkout by default; no customer account requirement. Secure cookie/session design, CSRF/access controls and validation; rate limit public write endpoints. Payment callback separately accessible only as required with provider verification, not blocked behind customer/admin authentication.
- Logs: trace correlation, redacted structured errors, no raw credentials, recipient PII, provider payloads or card data. Alerts on errors and paid/fulfilment inconsistency. Data retention and deletion agreed with merchant.
- No real personal data or Google tracking in development. Analytics consent/config reviewed before use. Protect admin/import media and backup access. No fabricated reviews or claims.
- Production changes CI gated; test builds with locked versions, vulnerability review, migration rehearsal, backups/time travel, restore drills. Rollback code independently from DB; never blindly restore DB after external payments or orders. Reconcile all external state.

## 2. Data and invariants
Use DATA_CONTRACT.md as merchant-facing contract; extend versioned schemas with product variants, numeric stock, actual weights/dimensions, packaging and provider identifiers once supplied. Preserve slug history and source URL. Store money in signed integer minor units with currency and explicit rounding rules; use separate tax/discount/shipping fields; no JS floating-point totals. Owner/accountant must confirm price display, currency, rounding, fiscal documents, receipt/refund and tax treatment. No sensitive historical customer import in MVP without separately authorized migration.

Logical entities (not a frozen schema): products, variants (unique SKU), categories, product_categories, media, cultivation_records, stock_movements, stock_reservations, carts/cart_items, orders/order_lines (immutable accepted price/quantity/currency/tax snapshots), payment_attempts, provider_events (unique provider event/transaction reference), shipments, shipment_attempts, order_status_events, content/articles, redirect_map, outbox_jobs. Separate order, payment, stock, shipment and settlement states rather than a single overloaded state. Persist reconciliation identifiers. Use foreign keys, uniqueness, CHECK constraints, indexes and transaction boundaries.

### Commerce go/no-go
Do not use a read-stock-then-write sequence without guarded atomicity. A D1 batch can be transactionally committed while a conditional UPDATE affected zero rows: this is not failure by itself. A guarded stock update, reservation insertion and order changes must fail/abort as a unit (e.g. database constraint/trigger abort or proven alternative design); verify all line items and duplicates. Prove exactly one acceptance under concurrent last-item orders, multi-line all-or-nothing, release-once reservation expiry and duplicate event processing. Test stale prices, quote expiry, mismatched currency, ambiguous provider timeout, delayed/reordered payment callbacks and late payment after reservation expiry. Reconcile/flag exceptions and never silently ship, oversell or refund automatically without approved policy. No real payment or waybill until sandbox verification and owner launch approval.

## 3. Design and product scope
Approved natural direction: leaf #4E7735; fresh green #88AA4E; cream #FFFCF5; pale green #EAF3D9; terracotta #BF704B. Fresh realistic imagery, approved logo only, Cyrillic-capable type, uncluttered mobile-first interface. Verify actual contrast for text/buttons; do not assume palette passes. Test 320/390/768/1024/1440/1920 CSS px, touch, keyboard, focus, reduced motion, labels/errors, and zoom. Target WCAG 2.2 AA with automated plus manual checks.
- Storefront: real catalog/category/variant pages, search, filters, cart, checkout, useful out-of-stock experience, guest ordering.
- Garden journal: editorial draft/published workflow, author/reviewer, source attribution and updated date, related products; useful seasonal, crop, beginner and balcony guides. No bulk AI content, false claims or imaginary reviews.
- Garden planner: area in m² or length x width, growing environment, season, light, goals, experience, budget. Distinguish gross usable area from planting area/path allocation and verify crop data. Use confirmed row/plant spacing and pack quantities, preserve unit types, never infer seed count from gram weight. Explain approximate estimates; no yield/germination guarantees. No shopping recommendations based on fake availability.
- Admin: product, variant, stock, content, order, approved fulfilment, refunds/reconciliation and audit history. Merchant can operate without developer intervention.

## 4. Delivery plan (engineering effort estimates, one experienced developer)
P00 — Foundation (1–3 engineering days): read docs, new ADR, official React Router Cloudflare template, pinned Node and package lock, dev server/SSR, local D1 transaction capability proof, CI and smoke test. No remote resource creation. Gate: clean installation and tests + explicit blockers documented.
P01 — Design system/storefront (3–6 days): visual fidelity to approved logo/prototype, responsive shell, home, empty catalog/journal states, components. Gate: screen review at target viewports, keyboard and accessibility.
P02 — Catalog + data migration (4–7 days): owner export mapping, SKU dedupe, dry-run import and idempotent upsert with validation/reconciliation report, published filters, canonical URL and product detail; R2 media. Gate: every included SKU reconciled; unknowns remain drafts; no aliases or silent discards.
P03 — Merchant admin (4–7 days): Access/app roles, product/media/content editing, stock/audit, order views. Gate: denied unauthorized requests, merchant can manage representative product and draft article.
P04 — Journal/calendar (3–5 days): SSR articles, taxonomy, publish workflow, related product selection, editorial validation. Gate: vetted launch content and truthful schema.
P05 — Garden planner (3–5 days): deterministic pure calculation and explainable results, verified inputs/provenance, budget constraints, quantity/units edge cases. Gate: area vs dimensions equivalence, decimals, missing values, insufficient budget, stock changes.
P06 — Cart/orders and inventory (6–10 days): server repricing, accepted quote, integer monetary values, immutable order snapshots, atomic stock reservations/expiry/duplicate safety, state transition and audit. Gate: transaction test matrix under concurrency, real remote D1 staging proof after approval; decide whether D1 remains acceptable.
P07 — Speedy (4–7 days): authorized test API, office/locker/address choice, availability/service validation, shipping quote from actual package/contract data, merchant-funded free-delivery policy, COD differences, confirm/requote, tracking/label idempotency and ambiguity recovery. Gate: all destination/price/timeout cases pass in approved test environment.
P08 — Payment (4–7 days): select provider/merchant account, hosted checkout, validated server callback, store order/currency/amount/provider references, deduplication, delayed callbacks, reconciliation, authorized refunds. COD stays unpaid until reconciled settlement; paid-card does not have COD amount. Gate: provider sandbox/contract tests; no PAN/CVV anywhere.
P09 — SEO/performance/security/ops (4–7 days, incremental throughout): full URL map, redirects/404/410, canonical, sitemap, structured data (truthful offers), robots, CSP and security headers, cache isolation, accessibility, metrics, restore and load/concurrency tests. Gate: crawl parity, no redirect chains, no indexed staging, no critical unresolved security/checkout issues.
P10 — Staging UAT and go-live (2–4 days): signed-off actual catalog and content, payment/carrier contracts and merchant/accountant-reviewed terms, fulfilment rehearsal, backup/restore and rollback, order delta plan, preserve old site, explicitly approved change window. Post-cutover monitor URL/traffic, checkout, order and stock discrepancies. Rollback routing/code if necessary; reconcile any orders made on either system, never overwrite valid paid orders.
P11 — Optimize (ongoing): baseline GSC and analytics, organic acquisition, mobile conversion, average basket, gross margin after fulfilment, planner-to-product clicks, returns, checkout failures and merchant workload.

Total indicative engineering effort 38–68 working days (rough estimate, not calendar promise). Tasks may overlap if dependencies allow. Excludes awaiting owner data, merchant onboarding, editorial writing/approval, legal review and unknown API problems; reduce scope instead of sacrificing payment/order correctness.

## 5. Shipping and payment provider gate
Speedy official REST API supports location/office/locker and address/service lookup, price calculation, shipment creation/labels/tracking. Use actual shipping origin, weight/dimension/packaging, service restrictions, COD rules and merchant rate; verify quote expiry and changed totals. Existing public policy suggests a EUR 25 threshold, but confirm exact condition, subtotal basis, eligible methods and fees. Never hard-code this as real commercial policy before approval.
myPOS hosted checkout is a candidate, not an accepted contract. Evaluate existing merchant provider first; check suitable official API/SDK, Worker runtime crypto/signature support, notification semantics, test credentials, settlement/currency, refunds and any source IP allowlisting restriction. Do not invent endpoints. Only a verified provider notification/status check can set paid. Browser success redirect is informational. Persist event safely before acknowledge; if write/ack fails handle retries; do not send duplicate shipment. External operations require reconciliation on ambiguous timeout; Queues are at-least-once, not exactly-once. Ensure unique business references/idempotency and durable state before scheduling, with outbox recovery or equivalent. Keep PII out of job payloads where possible.

## 6. SEO and release checklist
- Existing site semence.bg remains untouched while developing. Collect actual URL inventory, sitemap, GSC/GA4 baseline, existing image/product data; domain/admin access only delegated with authorization.
- Preserve valuable routes where possible; reviewed 1:1 301 only where necessary, intentional 410 where approved, no chains/open redirects. Proper 404. SSR HTML with title, description, H1, meaningful anchors, unique canonical; localized bg-BG content. Indexable pages only in XML sitemap; noindex private stages/cart/admin and excluded empty/faceted/draft pages. Google Merchant Center feed only verified products.
- Product/Offer/BreadcrumbList/Article structured data appropriate to page and consistent with user-visible verified facts; no fake ratings.
- Mobile field CWV targets p75 LCP <= 2.5s, INP <= 200ms, CLS <= 0.1; measure lab separately (no simulated field claim), budgets for JS/images/fonts, lazy-load below-fold media, preserve image dimensions.
- UAT with actual merchant and sandbox accounts. Owner approval, no credentials in Git, restore rehearsal, monitoring and incident/rollback procedure. No real charges/waybills until explicitly authorized.
- Set Workers paid plan and cost alerts before public production; no claim of fixed total cost. Budget and recovery objectives need owner agreement; avoid hard spending cutoffs that could abruptly break checkout without contingency.

## 7. Official documentation reviewed
- Cloudflare React Router: https://developers.cloudflare.com/workers/framework-guides/web-apps/react-router/
- Cloudflare full-stack assets: https://developers.cloudflare.com/workers/static-assets/routing/full-stack-application/
- D1 SQL/transactions: https://developers.cloudflare.com/d1/sql-api/sql-statements/
- D1 limits: https://developers.cloudflare.com/d1/platform/limits/
- D1 data location: https://developers.cloudflare.com/d1/configuration/data-location/
- D1 recovery: https://developers.cloudflare.com/d1/reference/time-travel/
- Hyperdrive: https://developers.cloudflare.com/hyperdrive/
- Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Workers practices: https://developers.cloudflare.com/workers/best-practices/
- Speedy integration: https://www.speedy.bg/bg/system-integration
- Speedy API: https://api.speedy.bg/web-api.html
- myPOS checkout: https://developers.mypos.com/apis/checkout-api/checkout-getting-started
- myPOS notification: https://developers.mypos.com/apis/checkout-api/purchase-notify
- Google e-commerce SEO: https://developers.google.com/search/docs/specialty/ecommerce
- Google product structured data: https://developers.google.com/search/docs/appearance/structured-data/product

Next action: run SEMENCE_PROMPT_001.md in the local docs-only repository. Do not deploy or touch production in P00.
