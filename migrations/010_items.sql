CREATE TABLE items (
    id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name         TEXT NOT NULL,
    default_unit TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX items_name_lower_idx ON items (lower(name));

UPDATE parcels SET item_description = upper(btrim(item_description))
WHERE item_description <> upper(btrim(item_description));

UPDATE parcels SET item_description = 'NATURAL CREAP'
WHERE lower(item_description) IN ('natural creap','natural crape','naural creap');

UPDATE parcels SET item_description = 'CHINON CHIFFON'
WHERE lower(item_description) IN ('chinon chiffon','chinnon chiffon');

INSERT INTO items (name, default_unit)
SELECT item_description, mode() WITHIN GROUP (ORDER BY primary_unit)
FROM parcels
WHERE item_description <> ''
GROUP BY item_description;
