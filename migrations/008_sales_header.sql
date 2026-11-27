BEGIN;

CREATE TABLE sales (
    id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    sale_code  TEXT NOT NULL UNIQUE DEFAULT ('S-' || lpad(nextval('sale_code_seq')::text, 5, '0')),
    buyer_ref  TEXT,
    sold_date  TIMESTAMPTZ NOT NULL DEFAULT now(),
    voided_at  TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO sales (id, sale_code, buyer_ref, sold_date, voided_at, created_at)
SELECT id, sale_code, buyer_ref, sold_date, voided_at, created_at FROM outbound_entries;

ALTER TABLE outbound_entries ADD COLUMN sale_id TEXT REFERENCES sales(id);
UPDATE outbound_entries SET sale_id = id;
ALTER TABLE outbound_entries ALTER COLUMN sale_id SET NOT NULL;
CREATE INDEX idx_outbound_sale ON outbound_entries(sale_id);

ALTER TABLE outbound_entries
  DROP COLUMN sale_code, DROP COLUMN buyer_ref, DROP COLUMN sold_date, DROP COLUMN voided_at;

COMMIT;
