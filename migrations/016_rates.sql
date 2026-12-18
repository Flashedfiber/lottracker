BEGIN;

ALTER TABLE parcels
  ADD COLUMN IF NOT EXISTS purchase_rate NUMERIC(10,2);

ALTER TABLE parcels DROP CONSTRAINT IF EXISTS parcels_purchase_rate_check;
ALTER TABLE parcels
  ADD CONSTRAINT parcels_purchase_rate_check CHECK (purchase_rate IS NULL OR purchase_rate >= 0);

ALTER TABLE outbound_entries
  ADD COLUMN IF NOT EXISTS sale_rate NUMERIC(10,2);

ALTER TABLE outbound_entries DROP CONSTRAINT IF EXISTS outbound_entries_sale_rate_check;
ALTER TABLE outbound_entries
  ADD CONSTRAINT outbound_entries_sale_rate_check CHECK (sale_rate IS NULL OR sale_rate >= 0);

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
    payment_note,
    purchase_rate
FROM parcels
ORDER BY received_date DESC;

COMMIT;
