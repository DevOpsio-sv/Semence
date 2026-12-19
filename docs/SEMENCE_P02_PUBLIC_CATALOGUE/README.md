# SEMENCE — Public catalogue migration handoff
Snapshot: 2026-12-18, semence.bg. For SEM-P02; staging only.

## Source and reconciliation
Published WooCommerce Store API:
- https://semence.bg/wp-json/wc/store/v1/products?per_page=100&page=1 (100 records)
- https://semence.bg/wp-json/wc/store/v1/products?per_page=100&page=2 (73 records)
- API X-WP-Total: 173; X-WP-TotalPages: 2. 173 distinct source IDs and product URLs.
- 173 EUR prices (0.50–3.15); 173 publicly reported in stock; 9 genuine published SKUs.
- 17 category terms, 7 brand terms; 171 products with brands (some multi-brand).
- 340 distinct public full-size image URLs, 172 products with images.
- 163 package quantities explicitly stated (162 titles, 1 description); 10 unknown.
- 43 records with public description; 43 factual candidate records, not supplier-approved.
- 1 product with both row and plant spacing ranges. No exact stock quantities or gross shipping weights.

## Files
- catalogue_staging.json: normalized full catalog and category/brand/cultivation structure.
- catalogue_staging.csv: flat equivalent, pipe-delimited lists inside CSV fields.
- product_categories.csv / product_brands.csv: precise many-to-many mappings keyed by source ID.
- categories.csv: parent relationships inferred only from observed category URLs; direct counts are memberships, not unique rollups.
- brands.csv: exact published brand terms, not verified legal manufacturer identity.
- media_manifest.csv: 340 image IDs, URLs, primary/gallery order and existing alt. No binary image files in this archive. Source URLs refer to website-served full-size assets, not necessarily original camera/master assets.
- fetch_media.py: optional local downloader for approved image reuse. Sequential, bounded files/checksums, no remote Cloudflare writes. Run from extracted archive, e.g. `python fetch_media.py --out ./media-staging --limit 3`; omit limit after approval.
- cultivation_candidates.csv: concise independently restated factual claims from merchant pages, with source URL and status. Retain ranges and context. Not approved agronomy, no inputs marked verified. Flower reference weights are not pack weights or pack seed counts.
- legacy_routes.csv: observed product/category/brand URLs, not an approved redirect plan; targets remain blank.
- extraction_report.json: counts, completeness, date and source response digests.
- P02_IMPORT_PROMPT.md: paste into existing implementation agent after required P02 gate.

CSV encoding UTF-8 BOM; JSON UTF-8. Blank CSV/null JSON means unknown. Prices use EUR string with 2 decimals and integer minor units. No private customer/order data or credentials. Public web pages and media links are not a grant of reuse rights.

## Explicit non-assumptions
- source_key=wc:<id> is a stable migration identity, not a merchant SKU. 164 missing merchant SKUs must remain null until authorization to assign new internal SKUs. Never silently label this key a manufacturer/merchant SKU.
- Existing DATA_CONTRACT v0.1 expects nonempty SKU and brand; this is a public **staging input**, deliberately not a contract-compliant import ready to activate. Add a mapping/validation gate, do not bypass the constraints.
- Preserve all categories and brands. Флориан/Флориян source variants may be equivalent; do not merge without review.
- Missing brands: Мащерка 0,5гр (904) and Зеле Балкан 5гр (629). Missing images: Фасул Маркони 40 гр. (1257).
- Products ID 1277 and 998 both appear to be Прекос F1, 25 seeds, but different published prices (EUR 1.60 vs 1.50); preserve both pending review, no deduplication by name.
- Product 484 Medelina has a title with F1 but its description calls it a direct cultivar. Do not assign cultivar type automatically.
- Product 488 pack 0.3g from explicitly published description, not title.
- Public in_stock is a storefront signal, not quantity or availability of physical inventory. No sales/reservations based on unknown stock.
- Package seed weight is NOT parcel weight for Speedy; gross packed shipment weight and dimensions remain unknown.
- Exact original SKU/stock, publisher rights, physical stock reconciliation, commercial terms and reliable cultivar data require review before launch, not before staging.
- Do not copy merchant marketing prose at scale. Create useful original product detail copy from verified facts; no invented seed yields or guarantees.
- Data is a dated snapshot, not synchronization. Re-fetch public data and reconcile approved stock and price before launch.
