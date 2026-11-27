ALTER TABLE parcels
  ADD COLUMN party_name TEXT,
  ADD COLUMN bill_number TEXT;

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
    CASE WHEN quantity_in - quantity_sold > 0 THEN true ELSE false END AS is_active
FROM parcels
ORDER BY received_date DESC;
