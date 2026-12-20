-- Commerce foundation: sellable variants from verified public review, inventory
-- reservations, carts, orders, payments, shipments, notifications, settings.
-- Does not invent prices, SKUs beyond existing merchant SKUs or source IDs,
-- stock quantities, tax rates, or merchant identity.

ALTER TABLE catalogue_variants ADD COLUMN shipping_weight_g INTEGER
  CHECK (shipping_weight_g IS NULL OR shipping_weight_g BETWEEN 1 AND 9007199254740991);
ALTER TABLE catalogue_variants ADD COLUMN sku_origin TEXT NOT NULL DEFAULT 'merchant'
  CHECK (sku_origin IN ('merchant', 'source'));

INSERT INTO catalogue_variants (
  sku, product_id, label, pack_unit, pack_quantity_milli, price_minor, currency, low_stock_threshold, sku_origin
)
SELECT
  CASE
    WHEN r.merchant_sku IS NOT NULL
      AND length(r.merchant_sku) BETWEEN 1 AND 64
      AND r.merchant_sku = upper(r.merchant_sku)
      AND r.merchant_sku GLOB '[A-Z0-9]*'
      AND r.merchant_sku NOT GLOB '*[^A-Z0-9._-]*'
    THEN r.merchant_sku
    ELSE 'WC' || CAST(r.source_product_id AS TEXT)
  END,
  r.product_id,
  NULL,
  r.pack_unit,
  r.pack_milli,
  r.price_minor,
  'EUR',
  NULL,
  CASE
    WHEN r.merchant_sku IS NOT NULL
      AND length(r.merchant_sku) BETWEEN 1 AND 64
      AND r.merchant_sku = upper(r.merchant_sku)
      AND r.merchant_sku GLOB '[A-Z0-9]*'
      AND r.merchant_sku NOT GLOB '*[^A-Z0-9._-]*'
    THEN 'merchant'
    ELSE 'source'
  END
FROM catalogue_public_review r
WHERE NOT EXISTS (
  SELECT 1 FROM catalogue_variants v WHERE v.product_id = r.product_id
);

DROP VIEW IF EXISTS inventory_balances;
DROP TRIGGER IF EXISTS inventory_movement_no_replace;
DROP TRIGGER IF EXISTS inventory_movement_verify;
DROP TRIGGER IF EXISTS inventory_movements_no_update;
DROP TRIGGER IF EXISTS inventory_movements_no_delete;

CREATE TABLE inventory_movements_v2 (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL COLLATE NOCASE REFERENCES catalogue_variants(sku),
  request_id TEXT NOT NULL UNIQUE CHECK (length(trim(request_id)) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('opening', 'receipt', 'correction', 'reserve', 'release', 'sale', 'return')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 0 AND 9007199254740991),
  expected_previous_id INTEGER,
  reason TEXT,
  actor_ref TEXT NOT NULL CHECK (length(trim(actor_ref)) > 0),
  physical_units INTEGER NOT NULL CHECK (physical_units BETWEEN 0 AND 9007199254740991),
  reserved_units INTEGER NOT NULL CHECK (reserved_units BETWEEN 0 AND physical_units),
  available_units INTEGER GENERATED ALWAYS AS (physical_units - reserved_units) VIRTUAL,
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (kind NOT IN ('receipt', 'reserve', 'release', 'sale', 'return') OR quantity > 0),
  CHECK (kind <> 'correction' OR (
    expected_previous_id IS NOT NULL AND reason IS NOT NULL AND length(trim(reason)) > 0
  )),
  CHECK (kind = 'correction' OR (expected_previous_id IS NULL AND reason IS NULL))
) STRICT;

INSERT INTO inventory_movements_v2 (
  id, sku, request_id, kind, quantity, expected_previous_id, reason, actor_ref,
  physical_units, reserved_units, recorded_at
)
SELECT id, sku, request_id, kind, quantity, expected_previous_id, reason, actor_ref,
  physical_units, reserved_units, recorded_at
FROM inventory_movements;

DROP TABLE inventory_movements;
ALTER TABLE inventory_movements_v2 RENAME TO inventory_movements;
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
    CASE NEW.kind
      WHEN 'opening' THEN NEW.physical_units <> NEW.quantity OR NEW.reserved_units <> 0
      WHEN 'receipt' THEN
        NEW.physical_units <> NEW.quantity + COALESCE((
          SELECT physical_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), 0)
        OR NEW.reserved_units <> COALESCE((
          SELECT reserved_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), 0)
      WHEN 'correction' THEN
        NEW.physical_units <> NEW.quantity
        OR NEW.reserved_units <> COALESCE((
          SELECT reserved_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), 0)
        OR NEW.physical_units < NEW.reserved_units
      WHEN 'reserve' THEN
        NEW.physical_units <> COALESCE((
          SELECT physical_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), -1)
        OR NEW.reserved_units <> NEW.quantity + COALESCE((
          SELECT reserved_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), 0)
        OR NEW.reserved_units > NEW.physical_units
      WHEN 'release' THEN
        NEW.physical_units <> COALESCE((
          SELECT physical_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), -1)
        OR NEW.reserved_units <> COALESCE((
          SELECT reserved_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), 0) - NEW.quantity
        OR NEW.reserved_units < 0
      WHEN 'sale' THEN
        NEW.physical_units <> COALESCE((
          SELECT physical_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), -1) - NEW.quantity
        OR NEW.reserved_units <> COALESCE((
          SELECT reserved_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), 0) - NEW.quantity
        OR NEW.physical_units < 0 OR NEW.reserved_units < 0
      WHEN 'return' THEN
        NEW.physical_units <> NEW.quantity + COALESCE((
          SELECT physical_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), 0)
        OR NEW.reserved_units <> COALESCE((
          SELECT reserved_units FROM inventory_movements WHERE sku = NEW.sku AND id < NEW.id ORDER BY id DESC LIMIT 1
        ), 0)
      ELSE 1
    END;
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

CREATE TABLE store_settings (
  key TEXT PRIMARY KEY NOT NULL CHECK (length(trim(key)) BETWEEN 1 AND 80),
  value TEXT,
  approval_status TEXT NOT NULL DEFAULT 'needs_merchant_approval'
    CHECK (approval_status IN ('needs_merchant_approval', 'approved')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

INSERT INTO store_settings (key, value, approval_status) VALUES
  ('merchant_name', NULL, 'needs_merchant_approval'),
  ('merchant_legal_name', NULL, 'needs_merchant_approval'),
  ('merchant_eik', NULL, 'needs_merchant_approval'),
  ('merchant_vat', NULL, 'needs_merchant_approval'),
  ('merchant_address', NULL, 'needs_merchant_approval'),
  ('contact_email', NULL, 'needs_merchant_approval'),
  ('contact_phone', NULL, 'needs_merchant_approval'),
  ('tax_mode', 'catalogue_prices_as_listed', 'needs_merchant_approval'),
  ('tax_rate_bps', NULL, 'needs_merchant_approval'),
  ('reservation_ttl_minutes', '30', 'approved'),
  ('packaging_overhead_g', NULL, 'needs_merchant_approval'),
  ('cod_enabled', 'false', 'needs_merchant_approval'),
  ('card_payments_enabled', 'false', 'needs_merchant_approval'),
  ('sales_enabled', 'true', 'approved'),
  ('notification_from', NULL, 'needs_merchant_approval');

CREATE TABLE legal_pages (
  slug TEXT PRIMARY KEY NOT NULL CHECK (slug IN (
    'contact', 'delivery-payment', 'terms', 'privacy', 'cookies', 'returns', 'merchant'
  )),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  publication_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published')),
  approval_status TEXT NOT NULL DEFAULT 'needs_legal_approval'
    CHECK (approval_status IN ('needs_legal_approval', 'approved')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

INSERT INTO legal_pages (slug, title, body, publication_status, approval_status) VALUES
  ('contact', 'Контакт', 'Страницата за контакт очаква потвърдени данни от търговеца. Това съдържание не е одобрено.', 'draft', 'needs_legal_approval'),
  ('delivery-payment', 'Доставка и плащане', 'Условията за доставка и плащане очакват одобрение от търговеца. Цените за доставка се изчисляват само от реални данни на Speedy, когато интеграцията е конфигурирана.', 'draft', 'needs_legal_approval'),
  ('terms', 'Общи условия', 'Общите условия са шаблон и изискват правен преглед. Текстът не е правно одобрен документ.', 'draft', 'needs_legal_approval'),
  ('privacy', 'Поверителност', 'Политиката за поверителност е шаблон и изисква правен преглед. Текстът не е правно одобрен документ.', 'draft', 'needs_legal_approval'),
  ('cookies', 'Бисквитки', 'Политиката за бисквитки е шаблон и изисква правен преглед. Текстът не е правно одобрен документ.', 'draft', 'needs_legal_approval'),
  ('returns', 'Връщане и рекламации', 'Условията за връщане и рекламации са шаблон и изискват правен преглед. Текстът не е правно одобрен документ.', 'draft', 'needs_legal_approval'),
  ('merchant', 'Данни за търговеца', 'Регистрационните данни на търговеца не са попълнени. Не се показват измислени ЕИК, ДДС номер или адрес.', 'draft', 'needs_legal_approval');

CREATE TABLE carts (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 16 AND 128),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE cart_items (
  cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  sku TEXT NOT NULL COLLATE NOCASE REFERENCES catalogue_variants(sku),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (cart_id, sku)
) STRICT;

CREATE TABLE checkout_intents (
  id TEXT PRIMARY KEY NOT NULL,
  cart_id TEXT NOT NULL REFERENCES carts(id),
  request_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('open', 'consumed', 'expired')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE orders (
  id TEXT PRIMARY KEY NOT NULL,
  public_ref TEXT NOT NULL UNIQUE,
  cart_id TEXT,
  checkout_request_id TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL CHECK (length(trim(customer_name)) BETWEEN 2 AND 160),
  customer_email TEXT NOT NULL CHECK (length(trim(customer_email)) BETWEEN 3 AND 320),
  customer_phone TEXT NOT NULL CHECK (length(trim(customer_phone)) BETWEEN 6 AND 40),
  invoice_requested INTEGER NOT NULL DEFAULT 0 CHECK (invoice_requested IN (0, 1)),
  invoice_company TEXT,
  invoice_eik TEXT,
  invoice_vat TEXT,
  invoice_address TEXT,
  delivery_method TEXT NOT NULL CHECK (delivery_method IN ('speedy_office', 'speedy_locker', 'speedy_address')),
  delivery_office_id TEXT,
  delivery_office_name TEXT,
  delivery_site_id TEXT,
  delivery_site_name TEXT,
  delivery_address TEXT,
  delivery_postcode TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('mypos_card', 'cod', 'dev_test')),
  currency TEXT NOT NULL CHECK (currency = 'EUR'),
  subtotal_minor INTEGER NOT NULL CHECK (subtotal_minor BETWEEN 0 AND 9007199254740991),
  delivery_minor INTEGER NOT NULL CHECK (delivery_minor BETWEEN 0 AND 9007199254740991),
  tax_minor INTEGER NOT NULL CHECK (tax_minor BETWEEN 0 AND 9007199254740991),
  total_minor INTEGER NOT NULL CHECK (total_minor BETWEEN 0 AND 9007199254740991),
  delivery_quote_source TEXT NOT NULL CHECK (delivery_quote_source IN ('speedy', 'dev_test')),
  order_status TEXT NOT NULL CHECK (order_status IN (
    'pending_confirmation', 'confirmed', 'processing', 'ready_for_shipment',
    'shipped', 'delivered', 'cancelled', 'returned'
  )),
  payment_status TEXT NOT NULL CHECK (payment_status IN (
    'unpaid', 'pending', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded'
  )),
  shipment_status TEXT NOT NULL CHECK (shipment_status IN (
    'unshipped', 'ready', 'created', 'in_transit', 'delivered', 'cancelled', 'returned'
  )),
  reservation_status TEXT NOT NULL CHECK (reservation_status IN (
    'none', 'held', 'consumed', 'released', 'expired'
  )),
  legal_acknowledged INTEGER NOT NULL CHECK (legal_acknowledged = 1),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX orders_by_created ON orders(created_at DESC);
CREATE INDEX orders_by_status ON orders(order_status, payment_status, shipment_status);

CREATE TABLE order_items (
  order_id TEXT NOT NULL REFERENCES orders(id),
  sku TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  variant_label TEXT,
  pack_unit TEXT,
  pack_quantity_milli INTEGER,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor BETWEEN 0 AND 9007199254740991),
  line_total_minor INTEGER NOT NULL CHECK (line_total_minor BETWEEN 0 AND 9007199254740991),
  PRIMARY KEY (order_id, sku)
) STRICT;

CREATE TABLE inventory_reservations (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  sku TEXT NOT NULL COLLATE NOCASE REFERENCES catalogue_variants(sku),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL CHECK (status IN ('held', 'consumed', 'released', 'expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX inventory_reservations_expiry ON inventory_reservations(status, expires_at);

CREATE TABLE payment_transactions (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  provider TEXT NOT NULL CHECK (provider IN ('mypos', 'dev_test', 'cod')),
  merchant_ref TEXT NOT NULL UNIQUE,
  provider_ref TEXT,
  amount_minor INTEGER NOT NULL CHECK (amount_minor BETWEEN 0 AND 9007199254740991),
  currency TEXT NOT NULL CHECK (currency = 'EUR'),
  status TEXT NOT NULL CHECK (status IN ('created', 'pending', 'paid', 'failed', 'cancelled', 'refunded')),
  raw_method TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX payment_transactions_by_order ON payment_transactions(order_id, created_at);

CREATE TABLE payment_events (
  id INTEGER PRIMARY KEY,
  payment_id TEXT REFERENCES payment_transactions(id),
  provider TEXT NOT NULL,
  event_key TEXT NOT NULL UNIQUE,
  signature_valid INTEGER NOT NULL CHECK (signature_valid IN (0, 1)),
  accepted INTEGER NOT NULL CHECK (accepted IN (0, 1)),
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE shipments (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
  provider TEXT NOT NULL CHECK (provider IN ('speedy', 'dev_test')),
  provider_shipment_id TEXT UNIQUE,
  tracking_number TEXT,
  service_id TEXT,
  label_r2_key TEXT,
  status TEXT NOT NULL CHECK (status IN ('created', 'in_transit', 'delivered', 'cancelled', 'returned', 'failed')),
  last_sync_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE notification_log (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT REFERENCES orders(id),
  kind TEXT NOT NULL CHECK (kind IN (
    'order_confirmation', 'payment_confirmation', 'shipment_confirmation',
    'tracking', 'cancellation', 'refund'
  )),
  recipient TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'sent', 'failed', 'skipped_dev')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE homepage_content (
  id TEXT PRIMARY KEY CHECK (id = 'default'),
  hero_kicker TEXT,
  hero_title TEXT,
  hero_lead TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
INSERT INTO homepage_content (id, hero_kicker, hero_title, hero_lead)
VALUES ('default', 'Семена за градината и балкона', 'Семена за добра реколта.',
  'Подбрани семена за зеленчуци, подправки и цветя — с ясен каталог и практически градински инструменти.');
