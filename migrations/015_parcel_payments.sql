BEGIN;

ALTER TABLE parcels
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_note TEXT;

CREATE INDEX IF NOT EXISTS idx_parcels_paid_at ON parcels (paid_at);

DROP VIEW IF EXISTS stock_summary;
CREATE VIEW stock_summary AS
SELECT
    gr_number,
    item_description,
    received_date,
    quantity_in,
    primary_unit,
    quantity_sold,
    (quantity_in - quantity_sold) AS quantity_remaining,
    unit_quantity,
    quantity_unit,
    party_name,
    bill_number,
    CASE WHEN quantity_in - quantity_sold > 0 THEN true ELSE false END AS is_active,
    paid_at,
    payment_note
FROM parcels
ORDER BY received_date DESC;

COMMIT;
