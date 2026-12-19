CREATE TABLE catalogue_manufacturers (
  manufacturer_key TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0)
) STRICT;

CREATE TABLE catalogue_categories (
  slug TEXT PRIMARY KEY NOT NULL CHECK (length(slug) BETWEEN 1 AND 100 AND slug NOT GLOB '*[^a-z0-9-]*'
    AND slug NOT GLOB '-*' AND slug NOT GLOB '*-' AND instr(slug, '--') = 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  parent_slug TEXT REFERENCES catalogue_categories(slug),
  CHECK (parent_slug IS NULL OR parent_slug <> slug)
) STRICT;

CREATE TRIGGER catalogue_category_no_cycle
BEFORE UPDATE OF parent_slug ON catalogue_categories
BEGIN
  SELECT RAISE(ABORT, 'category cycle') WHERE OLD.slug IN (
    WITH RECURSIVE ancestors(slug) AS (
      SELECT NEW.parent_slug
      UNION
      SELECT c.parent_slug FROM catalogue_categories c JOIN ancestors a ON c.slug = a.slug
    )
    SELECT slug FROM ancestors
  );
END;

CREATE TRIGGER catalogue_category_insert_no_cycle
AFTER INSERT ON catalogue_categories
BEGIN
  SELECT RAISE(ABORT, 'category cycle') WHERE NEW.slug IN (
    WITH RECURSIVE ancestors(slug) AS (
      SELECT NEW.parent_slug
      UNION
      SELECT c.parent_slug FROM catalogue_categories c JOIN ancestors a ON c.slug = a.slug
    )
    SELECT slug FROM ancestors
  );
END;

CREATE TABLE catalogue_products (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 100 AND slug NOT GLOB '*[^a-z0-9-]*'
    AND slug NOT GLOB '-*' AND slug NOT GLOB '*-' AND instr(slug, '--') = 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  description TEXT,
  crop TEXT,
  manufacturer_key TEXT REFERENCES catalogue_manufacturers(manufacturer_key),
  seo_title TEXT,
  seo_description TEXT,
  publication_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published', 'archived'))
) STRICT;

CREATE TABLE catalogue_variants (
  sku TEXT PRIMARY KEY NOT NULL COLLATE NOCASE
    CHECK (length(sku) BETWEEN 1 AND 64 AND sku = upper(sku)
      AND sku GLOB '[A-Z0-9]*' AND sku NOT GLOB '*[^A-Z0-9._-]*'),
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  label TEXT,
  pack_unit TEXT CHECK (pack_unit IN ('seed', 'piece', 'g', 'kg')),
  pack_quantity_milli INTEGER CHECK (pack_quantity_milli BETWEEN 1 AND 9007199254740991),
  price_minor INTEGER CHECK (price_minor BETWEEN 0 AND 9007199254740991),
  currency TEXT CHECK (currency = 'EUR'),
  low_stock_threshold INTEGER CHECK (low_stock_threshold BETWEEN 0 AND 9007199254740991),
  CHECK ((price_minor IS NULL) = (currency IS NULL)),
  CHECK ((pack_unit IS NULL) = (pack_quantity_milli IS NULL)),
  CHECK (pack_unit NOT IN ('seed', 'piece') OR pack_quantity_milli % 1000 = 0)
) STRICT;
CREATE INDEX catalogue_variants_by_product ON catalogue_variants(product_id);

CREATE TABLE catalogue_product_categories (
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  category_slug TEXT NOT NULL REFERENCES catalogue_categories(slug),
  PRIMARY KEY (product_id, category_slug)
) STRICT;
CREATE INDEX catalogue_products_by_category ON catalogue_product_categories(category_slug, product_id);

CREATE TABLE catalogue_product_attributes (
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  attribute_key TEXT NOT NULL,
  value_text TEXT NOT NULL CHECK (length(trim(value_text)) > 0),
  PRIMARY KEY (product_id, attribute_key)
) STRICT;

CREATE TABLE catalogue_cultivation_profiles (
  sku TEXT PRIMARY KEY NOT NULL COLLATE NOCASE REFERENCES catalogue_variants(sku),
  plant_spacing_mm INTEGER CHECK (plant_spacing_mm BETWEEN 1 AND 9007199254740991),
  row_spacing_mm INTEGER CHECK (row_spacing_mm BETWEEN 1 AND 9007199254740991),
  seeds_per_pack INTEGER CHECK (seeds_per_pack BETWEEN 1 AND 9007199254740991),
  source_url TEXT NOT NULL CHECK (source_url LIKE 'https://%' OR source_url LIKE 'http://%'),
  verified_on TEXT NOT NULL CHECK (verified_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND date(verified_on) IS NOT NULL AND date(verified_on) = verified_on),
  CHECK ((plant_spacing_mm IS NULL) = (row_spacing_mm IS NULL)),
  CHECK (plant_spacing_mm IS NOT NULL OR seeds_per_pack IS NOT NULL)
) STRICT;

CREATE TABLE catalogue_product_media (
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 999),
  source_url TEXT NOT NULL CHECK (source_url LIKE 'https://%' OR source_url LIKE 'http://%'),
  alt_text TEXT CHECK (length(trim(alt_text)) > 0),
  PRIMARY KEY (product_id, position),
  UNIQUE (product_id, source_url)
) STRICT;

CREATE TABLE catalogue_imports (
  source_system TEXT NOT NULL,
  fingerprint TEXT NOT NULL CHECK (length(fingerprint) = 64),
  contract_version INTEGER NOT NULL CHECK (contract_version > 0),
  imported_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (source_system, fingerprint)
) STRICT;

CREATE TABLE catalogue_product_sources (
  source_system TEXT NOT NULL,
  external_product_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  PRIMARY KEY (source_system, external_product_id),
  UNIQUE (source_system, product_id)
) STRICT;

CREATE TABLE catalogue_variant_sources (
  source_system TEXT NOT NULL,
  external_variant_id TEXT NOT NULL,
  external_product_id TEXT NOT NULL,
  sku TEXT NOT NULL COLLATE NOCASE REFERENCES catalogue_variants(sku),
  source_url TEXT NOT NULL CHECK (source_url LIKE 'https://%' OR source_url LIKE 'http://%'),
  fingerprint TEXT NOT NULL,
  source_row INTEGER NOT NULL CHECK (source_row > 1),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('draft', 'verified')),
  PRIMARY KEY (source_system, external_variant_id),
  UNIQUE (source_system, sku),
  FOREIGN KEY (source_system, external_product_id)
    REFERENCES catalogue_product_sources(source_system, external_product_id),
  FOREIGN KEY (source_system, fingerprint) REFERENCES catalogue_imports(source_system, fingerprint)
) STRICT;

CREATE TABLE catalogue_legacy_urls (
  source_path TEXT PRIMARY KEY NOT NULL CHECK (substr(source_path, 1, 1) = '/' AND substr(source_path, 2, 1) <> '/'),
  target_path TEXT CHECK (substr(target_path, 1, 1) = '/' AND substr(target_path, 2, 1) <> '/'),
  status INTEGER NOT NULL CHECK (
    (status = 200 AND target_path IS NOT NULL AND target_path = source_path) OR
    (status = 301 AND target_path IS NOT NULL AND target_path <> source_path) OR
    (status = 410 AND target_path IS NULL)
  )
) STRICT;

-- Each movement is the sole write to stock. Its resulting balance is checked
-- against the preceding movement in the same SQLite write transaction.
CREATE TABLE inventory_movements (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL COLLATE NOCASE REFERENCES catalogue_variants(sku),
  request_id TEXT NOT NULL UNIQUE CHECK (length(trim(request_id)) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('opening', 'receipt', 'correction')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 0 AND 9007199254740991),
  expected_previous_id INTEGER,
  reason TEXT,
  actor_ref TEXT NOT NULL CHECK (length(trim(actor_ref)) > 0),
  physical_units INTEGER NOT NULL CHECK (physical_units BETWEEN 0 AND 9007199254740991),
  reserved_units INTEGER NOT NULL CHECK (reserved_units BETWEEN 0 AND physical_units),
  available_units INTEGER GENERATED ALWAYS AS (physical_units - reserved_units) VIRTUAL,
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (kind <> 'receipt' OR quantity > 0),
  CHECK (kind <> 'correction' OR (
    expected_previous_id IS NOT NULL AND reason IS NOT NULL AND length(trim(reason)) > 0
  )),
  CHECK (kind = 'correction' OR (expected_previous_id IS NULL AND reason IS NULL))
) STRICT;
CREATE INDEX inventory_history_by_sku ON inventory_movements(sku, id DESC);

CREATE TRIGGER inventory_movement_no_replace
BEFORE INSERT ON inventory_movements
BEGIN
  SELECT RAISE(ABORT, 'stock movement identity already used') WHERE EXISTS (
    SELECT 1 FROM inventory_movements WHERE request_id = NEW.request_id OR id = NEW.id
  );
END;

CREATE TRIGGER inventory_movement_verify
AFTER INSERT ON inventory_movements
BEGIN
  SELECT RAISE(ABORT, 'stock opening state conflict') WHERE
    (NEW.kind = 'opening') <> NOT EXISTS (
      SELECT 1 FROM inventory_movements WHERE sku = NEW.sku AND id <> NEW.id
    );
  SELECT RAISE(ABORT, 'stock movement out of sequence') WHERE EXISTS (
    SELECT 1 FROM inventory_movements WHERE sku = NEW.sku AND id > NEW.id
  );
  SELECT RAISE(ABORT, 'stock changed since count') WHERE NEW.kind = 'correction' AND
    NEW.expected_previous_id <> (
      SELECT max(id) FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id
    );
  SELECT RAISE(ABORT, 'invalid resulting stock') WHERE
    NEW.physical_units <> NEW.quantity + COALESCE((
      SELECT physical_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
    ), 0) * (NEW.kind = 'receipt') OR
    NEW.reserved_units <> COALESCE((
      SELECT reserved_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
    ), 0);
END;

CREATE TRIGGER inventory_movements_no_update
BEFORE UPDATE ON inventory_movements
BEGIN
  SELECT RAISE(ABORT, 'stock history is append-only');
END;

CREATE TRIGGER inventory_movements_no_delete
BEFORE DELETE ON inventory_movements
BEGIN
  SELECT RAISE(ABORT, 'stock history is append-only');
END;

CREATE VIEW inventory_balances AS
SELECT m.sku, m.id AS version, m.physical_units, m.reserved_units, m.available_units
FROM inventory_movements m
WHERE m.id = (SELECT max(last.id) FROM inventory_movements last WHERE last.sku = m.sku);
