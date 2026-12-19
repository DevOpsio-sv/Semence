# SEM-P02A — Catalogue CSV contract v1

This is the normalized handoff format for [the original data contract](DATA_CONTRACT.md).
It is not a raw WooCommerce export or a production import command. Map merchant
fields explicitly in P02B; do not generate missing facts. Header-only templates
are in `data/templates/`.

## Files and validation

Use the exact file names and column order in the templates, UTF-8 (optional BOM),
comma delimiter, LF or CRLF, and double quotes for fields containing commas,
quotes or newlines. Escape a quote as `""`. Outer whitespace is trimmed. Empty
optional values mean unknown. Physical CSV line numbers are used in reports.

| File | Rows and rules |
|---|---|
| `categories-v1.csv` (required) | One row per stable source category key (`source_category`), mapped to a distinct canonical `slug` and display `name`. `parent_slug` references a canonical category slug in the same file or is blank at the root. Duplicate keys/slugs, missing parents and cycles fail validation. Keys and names are supplied by the mapping, not derived from crop labels. |
| `catalogue-v1.csv` (required) | One row per sellable variant. `external_product_id`, `external_variant_id`, `sku`, `product_slug`, `product_name`, `source_category`, `source_url`, and `verification_status` are required. External IDs are stable and case-sensitive. SKU is case-insensitively unique, normalized to uppercase ASCII, 1–64 characters, starting with a letter/digit; dots, underscores and hyphens are allowed after the first character. Each product has one stable slug. Repeated product rows must agree on product fields and category mappings; separate multiple source category keys with `\|`. `description`, `crop`, `variant_label`, `seo_title` and `seo_description` are optional. Supply `manufacturer_key` and `manufacturer_name` together when known; use the same name for every instance of a key. |
| `media-v1.csv` (optional) | Multiple image references per product. `external_product_id`, position 0–999 and absolute HTTP(S) `image_url` are required; position 0 is primary. Positions and URLs cannot repeat within a product. URLs cannot contain credentials, fragments or literal spaces. Alt text is required for the primary image of a verified product. Validation checks URL syntax only; it does not fetch files, verify rights or upload to R2. |
| `attributes-v1.csv` (optional) | One known text value per product and stable `attribute_key` (e.g. a merchant-confirmed colour). Omit unknown values rather than inventing text. The importer does not derive facet vocabularies from free text. |
| `cultivation-v1.csv` (optional) | One profile per SKU. `plant_spacing_cm` and `row_spacing_cm` are positive, paired, and precise to at most one decimal place; `seeds_per_pack` is a positive integer when confirmed. Any known measurement requires an absolute HTTP(S) `source_url` and valid `verified_on` calendar date (`YYYY-MM-DD`). An unknown value remains null; an entirely unknown profile is not stored. Extra columns are rejected. Seed counts are never inferred from pack weight. |
| `redirects-v1.csv` (optional) | One row per legacy path for the future routing review. `200` retains an identical target; `301` points directly to a distinct planned `/shop/<slug>`, existing route, or retained `200` path; `410` has a blank target. Paths are rooted and case-sensitive; Unicode NFC, percent encoding, and trailing slash are normalized for collision checks. Queries, fragments, encoded separators, authority/absolute URLs, traversal segments, duplicates, loops and chains are rejected. Redirects and removals cannot replace existing storefront/system routes or planned canonical paths. Nothing serves these mappings in P02A. |

Slugs (including manufacturer, category, attribute and source-system slugs) are
lowercase ASCII letters/digits with interior hyphens, up to 100 characters.
Prices are nonnegative decimal strings with at most two fractional digits and
explicit `EUR`, or both cells are blank. EUR is the only supported currency in
v1, consistent with the provisional contract; there is no conversion or rounding.
Price storage is integer EUR minor units. `pack_unit` (`seed`, `piece`, `g`, `kg`)
and `pack_quantity` are paired; counts are integers and mass accepts up to three
decimals in the stated unit. The database stores thousandths of the stated unit.
The stock unit is one sellable variant pack. `physical_units` and optional
`low_stock_threshold` are nonnegative integers. Blank physical stock is unknown,
not zero. All scaled values must fit JavaScript's safe integer range.

`verification_status` is `draft` or `verified`. Verified records require known
packaging, price, physical quantity (zero is valid) and primary image/alt text.
The flag is supplied evidence for review; the tool cannot verify who approved it.
The opening writer stores every product as a draft regardless of the flag.

## Run a read-only dry run

```powershell
npm run catalogue:dry-run -- tests/fixtures/catalogue-v1 synthetic-tests
```

For private data, use a directory outside the repository. To save clean JSON on
PowerShell without npm's script banner:

```powershell
npm --silent run catalogue:dry-run -- 'C:\private\semence-normalized' merchant-export |
  Set-Content -Encoding utf8 'C:\private\semence-dry-run.json'
```

The report contains a version, SHA-256 fingerprint of the ordered input files
as decoded text, counts and file/line/field/severity/code/message diagnostics.
Exit `0` means valid input (possibly with warnings); `1` means validation
failed; `2` means invocation, file-read or decoding error. The CLI has no D1
connection, network requests or write mode. A clean dry run does not preflight
against existing database rows or reconcile an external stock snapshot.
