-- Additive inventory modes. Does not write stock quantities or change existing balances.
ALTER TABLE catalogue_variants ADD COLUMN inventory_mode TEXT NOT NULL DEFAULT 'tracked'
  CHECK (inventory_mode IN ('tracked', 'untracked', 'unavailable'));
