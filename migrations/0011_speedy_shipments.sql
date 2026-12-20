-- Additive Speedy shipment, quote and access fields. Does not rewrite existing orders.

ALTER TABLE orders ADD COLUMN access_token TEXT;
ALTER TABLE orders ADD COLUMN delivery_service_id TEXT;
ALTER TABLE orders ADD COLUMN delivery_quote_at TEXT;
ALTER TABLE orders ADD COLUMN delivery_weight_g INTEGER
  CHECK (delivery_weight_g IS NULL OR delivery_weight_g BETWEEN 1 AND 9007199254740991);
ALTER TABLE orders ADD COLUMN delivery_street TEXT;
ALTER TABLE orders ADD COLUMN delivery_street_no TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS orders_access_token ON orders(access_token)
  WHERE access_token IS NOT NULL;

ALTER TABLE shipments ADD COLUMN parcel_ids TEXT;
ALTER TABLE shipments ADD COLUMN operation_state TEXT NOT NULL DEFAULT 'idle'
  CHECK (operation_state IN ('idle', 'creating', 'created', 'ambiguous', 'cancelling', 'cancelled', 'failed'));
ALTER TABLE shipments ADD COLUMN last_error TEXT;
ALTER TABLE shipments ADD COLUMN cancelled_at TEXT;
ALTER TABLE shipments ADD COLUMN updated_at TEXT;

CREATE TABLE shipment_events (
  id INTEGER PRIMARY KEY,
  shipment_id TEXT NOT NULL REFERENCES shipments(id),
  event_key TEXT NOT NULL UNIQUE,
  operation_code INTEGER,
  description TEXT NOT NULL,
  place TEXT,
  occurred_at TEXT,
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX shipment_events_by_shipment ON shipment_events(shipment_id, id);

CREATE TABLE shipment_operations (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL CHECK (kind IN ('create', 'cancel', 'print', 'track', 'sync')),
  request_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('started', 'succeeded', 'failed', 'ambiguous')),
  provider_ref TEXT,
  error_summary TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX shipment_operations_by_order ON shipment_operations(order_id, created_at);
