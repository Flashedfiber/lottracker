ALTER TABLE parcels
  ADD COLUMN primary_unit TEXT CHECK (primary_unit IN ('meters', 'pieces'));

-- Backfill existing rows so the constraint below doesn't break on old data
UPDATE parcels SET primary_unit = 'meters' WHERE primary_unit IS NULL;

-- Repurpose quantity_unit as the fixed 'taka_bale' label for the informational field
ALTER TABLE parcels DROP CONSTRAINT IF EXISTS parcels_quantity_unit_check;
ALTER TABLE parcels ADD CONSTRAINT parcels_quantity_unit_check CHECK (quantity_unit IN ('taka_bale'));
UPDATE parcels SET quantity_unit = 'taka_bale' WHERE unit_quantity IS NOT NULL;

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
    CASE WHEN quantity_in - quantity_sold > 0 THEN true ELSE false END AS is_active
FROM parcels
ORDER BY received_date DESC;
