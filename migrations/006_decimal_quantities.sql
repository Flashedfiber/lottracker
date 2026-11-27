ALTER TABLE parcels
  ALTER COLUMN quantity_in TYPE NUMERIC(10,2),
  ALTER COLUMN quantity_sold TYPE NUMERIC(10,2);

ALTER TABLE outbound_entries
  ALTER COLUMN quantity_sold TYPE NUMERIC(10,2);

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
