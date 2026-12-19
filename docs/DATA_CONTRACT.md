# Data contract v0.1
UTF-8 CSV, comma delimiter, header as specified in data/templates. One distinct sellable
SKU per catalogue row. No raw WordPress/WooCommerce fields are assumed. A mapping adapter
will be created for the real export. Empty fields represent unknown and are never guessed.

## catalogue
- sku: stable, nonempty, unique merchant SKU (case insensitive duplicates flagged).
- product_name, crop, category_path, brand: nonempty strings; category hierarchy separated by >.
- pack_unit, pack_quantity: g, seed, piece, kg or empty if unknown; unit/quantity both supplied
  or both blank. Positive decimal, integer for seed/piece.
- price_eur: nonnegative decimal with max 2 decimal places; blank only under draft status.
- currency: EUR (provisional data contract, merchant confirms primary currency).
- stock_status: in_stock, out_of_stock, backorder, unknown.
- source_url: absolute HTTP(S) existing product URL (may repeat for variants).
- image_url: absolute HTTP(S), optional for drafts, required for verified records.
- verification_status: draft or verified. Verified requires price, pack and known stock status;
  status represents signed-off owner verification, not independently established by validator.

## cultivation
One row per SKU with verified applicable cultivation parameters where possible. Optional file
can contain only its header. plant_spacing_cm, row_spacing_cm, seeds_per_pack, source_url,
verified_on (ISO date YYYY-MM-DD). Both spacings present or both blank, positive, and
verified source and date mandatory for nonempty planting data. seeds_per_pack must be
an integer. No inferred seeds per gram. Source and date should come from owner/supplier.
Validation does not certify agronomic correctness. Model separately supports unknown attributes.

## redirects
source_path, target_path, status. Use rooted domain-relative paths, no query/fragment, no
protocol/authority. source paths must be unique (normalised percent encoding for collision
checks), and if status=301 target must differ and not redirect again (no chains/loops).
status=200 means retain identical path; status=410 means intentional removal (blank target)
only after review. Actual URL responses and content parity need staging checks.

## privacy
No customer records, order history, credentials, personal contact data, or sensitive analytics
in source data. Private merchant exports remain outside Git. Only draft synthetic fixtures in tests.

For P02A's versioned CSV intake, field definitions and dry-run commands, see
[Catalogue CSV contract v1](CATALOGUE_IMPORT_V1.md).
