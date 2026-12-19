# Initial backlog and delivery sequence

| ID | Outcome | Verification / dependency |
|---|---|---|
| M0-01 | Owner authorisation, brand approval, shared secure workflow | Owner confirms scope; no credentials pasted |
| M0-02 | Neutral SKU contract, data export and URL inventory | Full expected row count reconciled, duplicates/errors reviewed |
| M0-03 | Platform fit-gap + decision | ADR approved; test product, checkout and editorial workflow; budget |
| M1-01 | Staging infrastructure | Private + noindex, TLS, backups and restore test; separate from current site |
| M1-02 | Catalogue adapter/import + admin | Repeat import idempotent, no silent dropped records, verified stock/price |
| M1-03 | Responsive theme/navigation/catalogue | Test at 320, 390, 768, 1024, 1440, 1920 px; keyboard and accessible forms |
| M1-04 | Journal/calendar & related products | Editorial approval, schema, internal links, authoritative cultivar details |
| M1-05 | Planner | Area/budget cases, decimals, missing values, verified product links, stock changes |
| M2-01 | Checkout and integrations | Test stock concurrency, order duplicates, failed courier/payment, cancellation, refunds |
| M2-02 | Operations | Logs, alerts, health, backup restoration, security checks, incident response |
| M3-01 | SEO rehearsal | Existing URL baseline, 200/301/410 mapping, canonical, sitemap, 404, crawl |
| M3-02 | Production readiness | Owner-approved legal settings, mobile accessibility, performance, e2e checkout |
| M3-03 | Cutover | Backup and freeze plan, old store retained, explicit owner approval, rollback rehearsed |

## Sprint 0 (first week, depending on owner availability)
Days 1–2: charter, repo, owner exports, catalogue contract, baseline. Days 3–4: data validation,
URL report and commerce fit-gap; stage a representative product only after confirmed platform.
Day 5: merchant review, ADR, signed-off definition of MVP and next sprint. These are targets
conditional on input, not a committed launch date.

## SEO acceptance
Verify unique H1/title/canonical, route correctness, structured product fields with verified
offer values, no fake ratings, image alt, sitemap contains canonical indexable 200 URLs,
old URLs preserved or intentional one-hop 301, noindex in staging, deliberate production
indexability release. Compare GSC coverage, organic traffic, 404 and conversions after release.
Performance target (not measurement): mobile p75 LCP <=2.5s, INP <=200ms, CLS <=0.1;
use lab checks before release and field data when adequate.

## Cutover and rollback
Preserve original domain and current shop. Secure backups (database, configuration, media)
and restore rehearsal. Freeze catalogue/checkout changes only during owner-approved window.
Reconcile deltas, test transactions end to end, then switch DNS/routing only if authorised.
Retain rollback routing and old instance; reconcile actual orders on either system without
overwriting or duplicating. After deployment verify checkout, 5xx/404, inventory and sitemap;
define thresholds with merchant; revert routing if loss, material data mismatch, or failed checkout.
