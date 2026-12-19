-- SEM-P04 journal and calendar local content.
CREATE TABLE journal_posts (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 120 AND slug NOT GLOB '*[^a-z0-9-]*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-' AND instr(slug,'--')=0),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  excerpt TEXT NOT NULL CHECK (length(trim(excerpt)) > 0),
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  topic TEXT NOT NULL DEFAULT 'general' CHECK (length(trim(topic)) > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  author_name TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (status <> 'published' OR published_at IS NOT NULL)
) STRICT;
CREATE INDEX journal_posts_status_published ON journal_posts(status, published_at DESC);

CREATE TABLE journal_post_products (
  post_id TEXT NOT NULL REFERENCES journal_posts(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES catalogue_products(id),
  PRIMARY KEY (post_id, product_id)
) STRICT;

CREATE TABLE calendar_entries (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 120 AND slug NOT GLOB '*[^a-z0-9-]*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-' AND instr(slug,'--')=0),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  season TEXT NOT NULL CHECK (season IN ('spring','summer','autumn','winter')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  source_url TEXT,
  reviewed_on TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (status <> 'published' OR (published_at IS NOT NULL AND source_url IS NOT NULL AND reviewed_on IS NOT NULL))
) STRICT;
CREATE INDEX calendar_entries_status_month ON calendar_entries(status, month, season);
