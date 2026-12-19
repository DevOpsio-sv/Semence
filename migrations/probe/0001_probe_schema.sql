-- SEMENCE P00 D1 capability probe schema (TEST-ONLY, NOT production schema).
-- Used by integration tests to prove transaction/atomicity behavior before any
-- real commerce schema is accepted.

DROP TABLE IF EXISTS probe_reservation_lines;
DROP TABLE IF EXISTS probe_reservations;
DROP TABLE IF EXISTS probe_inventory;
DROP TABLE IF EXISTS probe_products;

CREATE TABLE probe_products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE probe_inventory (
  product_id TEXT PRIMARY KEY REFERENCES probe_products(id) ON DELETE RESTRICT,
  available_units INTEGER NOT NULL CHECK (available_units >= 0)
);

CREATE TABLE probe_reservations (
  id TEXT PRIMARY KEY,
  request_ref TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'released')),
  created_at TEXT NOT NULL
);

CREATE TABLE probe_reservation_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id TEXT NOT NULL REFERENCES probe_reservations(id) ON DELETE RESTRICT,
  product_id TEXT NOT NULL REFERENCES probe_products(id) ON DELETE RESTRICT,
  units INTEGER NOT NULL CHECK (units > 0)
);

CREATE TRIGGER trg_reserve_units_before_insert
BEFORE INSERT ON probe_reservation_lines
BEGIN
  SELECT RAISE(ABORT, 'unknown_product')
    WHERE (SELECT available_units FROM probe_inventory WHERE product_id = NEW.product_id) IS NULL;
  SELECT RAISE(ABORT, 'insufficient_stock')
    WHERE (SELECT available_units FROM probe_inventory WHERE product_id = NEW.product_id) < NEW.units;
  UPDATE probe_inventory
    SET available_units = available_units - NEW.units
    WHERE product_id = NEW.product_id;
END;
