-- Local derivative registry. The 0002 table had no format column and no provenance;
-- it is replaced before any derivative row exists in a P02B preview database.
DROP TABLE catalogue_public_derivatives;

CREATE TABLE catalogue_public_media_sources (
  image_id INTEGER PRIMARY KEY REFERENCES catalogue_public_images(image_id),
  source_url TEXT NOT NULL,
  mime TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif')),
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 8192),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 8192),
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
  downloaded_on TEXT NOT NULL,
  rights_status TEXT NOT NULL CHECK (rights_status = 'requires_merchant_confirmation')
) STRICT;

CREATE TABLE catalogue_public_derivatives (
  image_id INTEGER NOT NULL REFERENCES catalogue_public_images(image_id),
  format TEXT NOT NULL CHECK (format IN ('webp', 'avif')),
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 1600),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 4096),
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  source_sha256 TEXT NOT NULL CHECK (length(source_sha256) = 64),
  derivative_sha256 TEXT NOT NULL CHECK (length(derivative_sha256) = 64),
  PRIMARY KEY (image_id, format, width)
) STRICT;
