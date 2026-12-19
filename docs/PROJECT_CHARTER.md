# SEMENCE — Project charter
## Goal
Deliver a modern and commercially viable gardening commerce and knowledge platform for
Bulgarian shoppers: real products, useful content, mobile-first conversion, and improved SEO.
## In scope (MVP)
- Approved identity and responsive design system; 320–1920 CSS px.
- Product/category pages, search, filters, cart, checkout, order management, stock and pricing.
- Existing merchant-confirmed delivery and payment rules; integration tested in staging.
- Journal, season calendar, related products; editorial review and clear authorship.
- Garden planner: area/length/width, preferences, budget; verified crop/variety spacing and
  pack quantity when available. Unknown values stay unknown; distinguish indicative area
  from agronomic advice; no guarantee of germination, yield or need.
- Technical SEO: URL inventory, canonical, valid structured data, sitemap, redirects,
  server-rendered pages, metadata, semantics, accessibility and performance.
- Monitoring, backups, restore rehearsal, deployment and rollback.
## Explicitly out of scope initially
Own checkout/payments engine, AI agronomist, native mobile app, marketplace,
microservices/Kubernetes, user community, major ERP integration, paid advertising automation.
No scraping of private data, owner passwords, customer exports, live checkout changes or domain cutover.
## Ownership / approvals
Merchant: confirm domain/shop ownership, approve brand, commercial rules and content;
provide exports and least-privilege delegated access. Developer: implement, test, document,
control staging and release. An agronomist or supplier checks cultivation data.
## Business KPIs
Measure baseline before setting numerical growth commitments: organic impressions/clicks,
mobile conversion, average order value, gross margin after fulfilment, repeat purchase,
abandoned checkout, stock discrepancies, planner-to-product click-through.
## Exit gates
M0 access/export/URL map and decision documented; M1 catalogue and staging pages;
M2 real end-to-end orders pass in sandbox/test merchant process; M3 SEO/QA pass, backups,
rollback rehearsal, explicit merchant release approval.
