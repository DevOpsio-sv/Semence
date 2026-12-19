-- Public observations are review data, not sellable variants or stock.
CREATE TABLE catalogue_public_review (
  product_id TEXT PRIMARY KEY NOT NULL REFERENCES catalogue_products(id),
  source_product_id INTEGER NOT NULL UNIQUE,
  source_system TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  merchant_sku TEXT UNIQUE COLLATE NOCASE,
  source_url TEXT NOT NULL,
  observed_on TEXT NOT NULL,
  price_minor INTEGER NOT NULL CHECK (price_minor BETWEEN 0 AND 9007199254740991),
  currency TEXT NOT NULL CHECK (currency = 'EUR'),
  pack_unit TEXT CHECK (pack_unit IN ('seed', 'piece', 'g', 'kg')),
  pack_milli INTEGER CHECK (pack_milli BETWEEN 1 AND 9007199254740991),
  search_key TEXT NOT NULL,
  observation TEXT NOT NULL CHECK (json_valid(observation)),
  cultivation_candidate TEXT CHECK (json_valid(cultivation_candidate)),
  CHECK ((pack_unit IS NULL) = (pack_milli IS NULL)),
  CHECK (pack_unit NOT IN ('seed', 'piece') OR pack_milli % 1000 = 0),
  FOREIGN KEY (source_system, fingerprint) REFERENCES catalogue_imports(source_system, fingerprint)
) STRICT;

CREATE TABLE catalogue_public_brands (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  source_url TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE catalogue_public_product_brands (
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  brand_id INTEGER NOT NULL REFERENCES catalogue_public_brands(id),
  PRIMARY KEY (product_id, brand_id)
) STRICT;
CREATE INDEX catalogue_public_brand_products ON catalogue_public_product_brands(brand_id, product_id);

CREATE TABLE catalogue_public_paths (
  path TEXT PRIMARY KEY NOT NULL,
  product_id TEXT UNIQUE REFERENCES catalogue_products(id),
  category_slug TEXT UNIQUE REFERENCES catalogue_categories(slug),
  brand_id INTEGER UNIQUE REFERENCES catalogue_public_brands(id),
  CHECK ((product_id IS NOT NULL) + (category_slug IS NOT NULL) + (brand_id IS NOT NULL) = 1)
) STRICT;

CREATE TABLE catalogue_public_images (
  image_id INTEGER PRIMARY KEY,
  product_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  UNIQUE (product_id, position),
  FOREIGN KEY (product_id, position) REFERENCES catalogue_product_media(product_id, position)
) STRICT;

-- Only locally reviewed derivatives registered by the media utility appear here.
CREATE TABLE catalogue_public_derivatives (
  image_id INTEGER NOT NULL REFERENCES catalogue_public_images(image_id),
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 1600),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 4096),
  source_sha256 TEXT NOT NULL CHECK (length(source_sha256) = 64),
  derivative_sha256 TEXT NOT NULL CHECK (length(derivative_sha256) = 64),
  PRIMARY KEY (image_id, width)
) STRICT;
