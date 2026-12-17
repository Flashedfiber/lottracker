BEGIN;

-- Split parties into inbound (suppliers) and outbound (buyers).
ALTER TABLE parties
  ADD COLUMN IF NOT EXISTS party_type TEXT NOT NULL DEFAULT 'inbound';

ALTER TABLE parties DROP CONSTRAINT IF EXISTS parties_party_type_check;
ALTER TABLE parties
  ADD CONSTRAINT parties_party_type_check CHECK (party_type IN ('inbound', 'outbound'));

-- Replace global unique name constraints with per-type case-insensitive uniqueness
-- so the same firm can exist separately as an inbound supplier and/or outbound buyer.
ALTER TABLE parties DROP CONSTRAINT IF EXISTS parties_name_key;
DROP INDEX IF EXISTS parties_name_lower_idx;
CREATE UNIQUE INDEX IF NOT EXISTS parties_type_name_lower_idx
  ON parties (party_type, lower(name));

-- Track optional preset outbound buyer party on sales (keeps buyer_ref for invoice/ref or legacy data).
ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS outbound_party_name TEXT;

COMMIT;
