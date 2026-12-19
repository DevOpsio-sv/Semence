-- SEM-P02C authentic cultivar photography.
-- Additive: original packaging rows stay untouched. Verified cultivar photos
-- may be cleared for local preview when a documented reuse licence exists.
-- Illustrative crop assets remain in the library but are no longer selected.

CREATE TABLE catalogue_public_photography_status (
  product_id TEXT PRIMARY KEY REFERENCES catalogue_products(id),
  coverage TEXT NOT NULL CHECK (coverage IN ('verified_cultivar', 'missing_authorized_photograph')),
  cultivar_name TEXT NOT NULL CHECK (length(trim(cultivar_name)) > 0),
  research_notes TEXT NOT NULL CHECK (length(trim(research_notes)) > 0),
  source_title TEXT,
  source_url TEXT,
  licence TEXT,
  attribution TEXT,
  reviewed_on TEXT NOT NULL
) STRICT;

CREATE TABLE catalogue_public_media_library_v2 (
  asset_key TEXT PRIMARY KEY CHECK (length(asset_key) BETWEEN 1 AND 80),
  asset_role TEXT NOT NULL CHECK (asset_role IN ('verified_cultivar', 'illustrative_crop')),
  crop_key TEXT,
  source_file TEXT NOT NULL CHECK (length(trim(source_file)) > 0),
  alt_text TEXT NOT NULL CHECK (length(trim(alt_text)) > 0),
  label TEXT,
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 8192),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 8192),
  source_sha256 TEXT NOT NULL CHECK (length(source_sha256) = 64),
  provenance TEXT NOT NULL CHECK (length(trim(provenance)) > 0),
  attribution TEXT NOT NULL CHECK (length(trim(attribution)) > 0),
  licence TEXT NOT NULL CHECK (length(trim(licence)) > 0),
  review_status TEXT NOT NULL CHECK (review_status IN (
    'merchant_confirmed', 'local_preview_cleared', 'requires_merchant_confirmation', 'rejected'
  )),
  added_on TEXT NOT NULL,
  source_url TEXT,
  licence_url TEXT,
  photographer TEXT,
  cultivar_name TEXT,
  CHECK (asset_role <> 'verified_cultivar' OR review_status IN ('merchant_confirmed', 'local_preview_cleared'))
) STRICT;

INSERT INTO catalogue_public_media_library_v2 (
  asset_key, asset_role, crop_key, source_file, alt_text, label, width, height,
  source_sha256, provenance, attribution, licence, review_status, added_on,
  source_url, licence_url, photographer, cultivar_name
)
SELECT asset_key, asset_role, crop_key, source_file, alt_text, label, width, height,
  source_sha256, provenance, attribution, licence, review_status, added_on,
  NULL, NULL, NULL, NULL
FROM catalogue_public_media_library;

CREATE TABLE catalogue_public_media_library_derivatives_v2 (
  asset_key TEXT NOT NULL REFERENCES catalogue_public_media_library_v2(asset_key),
  format TEXT NOT NULL CHECK (format IN ('webp', 'avif')),
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 1600),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 4096),
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  source_sha256 TEXT NOT NULL CHECK (length(source_sha256) = 64),
  derivative_sha256 TEXT NOT NULL CHECK (length(derivative_sha256) = 64),
  PRIMARY KEY (asset_key, format, width)
) STRICT;

INSERT INTO catalogue_public_media_library_derivatives_v2
SELECT * FROM catalogue_public_media_library_derivatives;

CREATE TABLE catalogue_public_product_media_map_v2 (
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  asset_key TEXT NOT NULL REFERENCES catalogue_public_media_library_v2(asset_key),
  media_role TEXT NOT NULL CHECK (media_role IN ('verified_cultivar', 'illustrative_crop')),
  match_reason TEXT NOT NULL CHECK (length(trim(match_reason)) > 0),
  assigned_on TEXT NOT NULL,
  PRIMARY KEY (product_id, asset_key)
) STRICT;

INSERT INTO catalogue_public_product_media_map_v2
SELECT * FROM catalogue_public_product_media_map;

DROP TABLE catalogue_public_product_media_map;
DROP TABLE catalogue_public_media_library_derivatives;
DROP TABLE catalogue_public_media_library;

ALTER TABLE catalogue_public_media_library_v2 RENAME TO catalogue_public_media_library;
ALTER TABLE catalogue_public_media_library_derivatives_v2 RENAME TO catalogue_public_media_library_derivatives;
ALTER TABLE catalogue_public_product_media_map_v2 RENAME TO catalogue_public_product_media_map;
