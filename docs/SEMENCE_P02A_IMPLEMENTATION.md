# SEM-P02A — Catalogue foundation and acceptance record

The approved storefront, route configuration, Worker, Wrangler config, security
headers, CI, dependency lockfile and previous tests were preserved. No merchant
export was present in the workspace; no real records were requested or loaded.

## Catalogue and inventory model

`migrations/0001_catalogue.sql` is a forward application migration, separate
from the P00 probe. Products own page copy, maker, status and canonical slug.
Variants own stable SKU, sellable packaging, precise money and the per-SKU
low-stock threshold. Hierarchical categories, links, media, attributes,
cultivation provenance and legacy paths are separate relations. Imported source
IDs, original URLs, source CSV lines and snapshot fingerprints remain available
for reconciliation. Slug and SKU should remain stable through routine merchant
edits; any public URL change needs a separate reviewed mapping.

`inventory_movements` is the authoritative append-only ledger. Each movement
stores its result; a trigger checks it against the previous movement for the
same SKU within the SQLite transaction. `inventory_balances` projects the last
movement; no separate stock field is edited in product records. Each record
maintains `0 ≤ reserved ≤ physical`; `available = physical − reserved`.
Unknown physical stock has no opening movement. Explicit opening zero does.
P02A starts reservations at zero and validates that these operations cannot
change them. Reservation allocation/release/expiry needs a later reviewed
migration and remote D1 proof. Corrections set an absolute counted quantity,
require a reason and check the balance version to reject a stale count.
Receipts add packs atomically. Both record an actor and request ID so retries
cannot duplicate a movement. Low stock is a queryable alert condition
(`available ≤ threshold`), excluding archived products and unknown balances;
no outbound alert channel is configured.

`app/modules/catalogue/catalogue.server.ts` and `inventory.server.ts` provide
parameterized operations for the future admin. Admin must present labels and
human-readable quantities; internal IDs, fingerprints, balance versions and
actor/request references should come from the application and authenticated
context. Draft creation, editing metadata/price, category and media assignment,
stock receipt/correction, threshold configuration, and publish/archive are
separate commands. Publication checks category, primary media and complete
variant package, price and stock; authorization and merchant approval are
future caller responsibilities. No admin, import or catalogue mutation route
is exposed.

## Repeatability and boundaries

The [v1 CSV contract](CATALOGUE_IMPORT_V1.md) and CLI validate incoming files
without any I/O to D1. The server-side opening writer is exercised only by
isolated D1 tests in P02A. It validates again, then writes a unique
`(source_system, fingerprint)` receipt and all opening records in one D1 batch.
Exact retries and concurrent submissions of the same snapshot are acknowledged
as already applied; a later SQL failure rolls back the receipt and every
earlier statement. A changed snapshot that collides with existing records fails
without overwriting merchant edits, replaying openings or changing stock.
P02B needs a reviewed reconciliation/update policy for changed snapshots,
category/manufacturer reuse, source identity changes and representative volume
before enabling any write entry point. The local whole-snapshot test is not a
remote D1 batch-size or throughput measurement.

## Merchant handoff needed for SEM-P02B

Supply a current authorized export and record counts, the source system and
export timestamp, plus the following. Label unavailable or unverified fields;
do not include credentials, order history or customer data.

1. **Identity and grouping:** stable source product and variant IDs, parent
   associations, exact SKU per sellable variant, aliases/duplicate decisions,
   owner-approved removals and expected counts per product/variant/category.
2. **Catalogue copy:** Bulgarian names and descriptions, crop/variety labels,
   variant option names/values, manufacturer or brand identifiers and display
   names, and approved visible, draft and discontinued records.
3. **Taxonomy:** existing category IDs, names, complete paths/parent IDs and
   product-to-category assignments; approved target mapping and labels.
4. **Packaging and price:** sellable pack quantity and unit, entered price per
   variant, explicit currency, expected customer-visible price, VAT-inclusive
   or exclusive treatment, and decisions on promotions or ambiguous prices.
   Supply shipment weight and dimensions separately where known; do not treat
   seed count or net pack weight as shipping measurements.
5. **Stock:** timestamped physical pack count per SKU, with whether the supplied
   figure is on-hand, available or reserved, location/scope of the count,
   known commitments/backorders and correction exceptions, unknown counts, and
   desired low-stock thresholds. Agree how existing commitments and changes
   between export and the opening count will be reconciled.
6. **Media:** approved original files or stable authorized source references,
   rights/credit, product and variant associations, primary image, gallery
   order and Bulgarian alt text. Identify missing or unapproved assets.
7. **Cultivation and attributes:** verified values with units, applicable SKU
   or variety, supplier/agronomist evidence URL or source document, and
   verification date. Confirm plant/row spacing and seeds per pack separately.
8. **SEO and acceptance:** authoritative URL inventory including legacy slugs,
   valuable aliases, approved retains/redirects/removals, approved SEO title
   and description where available, and a named merchant reviewer for row
   reconciliation and publication decisions.

P02A is local only. Approval is required before proceeding to P02B.
