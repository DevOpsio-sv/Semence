-- SEM-P02C photographic media roles and reusable illustration library.
-- Additive and backward-compatible: existing packaging images keep their rows and
-- bytes; the default role covers position 0 (original packaging front).
ALTER TABLE catalogue_public_images
  ADD COLUMN media_role TEXT NOT NULL DEFAULT 'packaging_front'
  CHECK (media_role IN ('packaging_front', 'packaging_back', 'packaging_gallery'));

-- Reusable photographic/illustrative assets not owned by a single imported
-- product. Original supplier packaging remains in catalogue_public_images and
-- catalogue_public_media_sources; this table never replaces it.
CREATE TABLE catalogue_public_media_library (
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
  CHECK (asset_role <> 'verified_cultivar' OR review_status = 'merchant_confirmed')
) STRICT;

CREATE TABLE catalogue_public_media_library_derivatives (
  asset_key TEXT NOT NULL REFERENCES catalogue_public_media_library(asset_key),
  format TEXT NOT NULL CHECK (format IN ('webp', 'avif')),
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 1600),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 4096),
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  source_sha256 TEXT NOT NULL CHECK (length(source_sha256) = 64),
  derivative_sha256 TEXT NOT NULL CHECK (length(derivative_sha256) = 64),
  PRIMARY KEY (asset_key, format, width)
) STRICT;

-- Explicit product-to-library mapping. Packaging mappings stay in
-- catalogue_public_images; this table only records reusable library assets.
CREATE TABLE catalogue_public_product_media_map (
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  asset_key TEXT NOT NULL REFERENCES catalogue_public_media_library(asset_key),
  media_role TEXT NOT NULL CHECK (media_role IN ('verified_cultivar', 'illustrative_crop')),
  match_reason TEXT NOT NULL CHECK (length(trim(match_reason)) > 0),
  assigned_on TEXT NOT NULL,
  PRIMARY KEY (product_id, asset_key)
) STRICT;
