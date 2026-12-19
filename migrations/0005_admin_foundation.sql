-- SEM-P03 admin foundation: users, sessions, audit, stock metadata.
-- Local-only/dev auth may seed an admin user; no remote resources.

CREATE TABLE admin_users (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(trim(email)) BETWEEN 3 AND 320),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager')),
  password_hash TEXT NOT NULL CHECK (length(password_hash) > 20),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE admin_sessions (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 128),
  user_id TEXT NOT NULL REFERENCES admin_users(id),
  csrf_token TEXT NOT NULL CHECK (length(csrf_token) >= 32),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL CHECK (expires_at GLOB '????-??-??T*Z'),
  revoked_at TEXT
) STRICT;
CREATE INDEX admin_sessions_by_user ON admin_sessions(user_id, expires_at);

CREATE TABLE admin_audit_log (
  id INTEGER PRIMARY KEY,
  actor_user_id TEXT REFERENCES admin_users(id),
  actor_email TEXT,
  action TEXT NOT NULL CHECK (length(trim(action)) > 0),
  entity_type TEXT NOT NULL CHECK (length(trim(entity_type)) > 0),
  entity_id TEXT,
  summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
  before_json TEXT,
  after_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX admin_audit_by_entity ON admin_audit_log(entity_type, entity_id, id DESC);
CREATE INDEX admin_audit_by_time ON admin_audit_log(id DESC);

-- Per-SKU threshold for merchant operations. Unknown stock remains unknown when
-- no inventory movement exists; a balance row means stock is known.
CREATE TABLE catalogue_variant_stock_settings (
  sku TEXT PRIMARY KEY NOT NULL COLLATE NOCASE REFERENCES catalogue_variants(sku),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold BETWEEN 0 AND 9007199254740991),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
