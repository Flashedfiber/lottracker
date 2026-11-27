ALTER TABLE parcels
  ADD COLUMN unit_quantity NUMERIC(10,2),
  ADD COLUMN quantity_unit TEXT CHECK (quantity_unit IN ('pieces', 'meters'));

-- Recreate the view to include the new informational fields
DROP VIEW IF EXISTS stock_summary;
CREATE VIEW stock_summary AS
SELECT
    gr_number,
    item_description,
    received_date,
    quantity_in,
    quantity_sold,
    (quantity_in - quantity_sold) AS quantity_remaining,
    unit_quantity,
    quantity_unit,
    CASE WHEN quantity_in - quantity_sold > 0 THEN true ELSE false END AS is_active
FROM parcels
ORDER BY received_date DESC;
