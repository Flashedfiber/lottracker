CREATE TABLE parcels (
    id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    gr_number        TEXT NOT NULL UNIQUE,
    item_description TEXT NOT NULL,
    received_date    TIMESTAMPTZ NOT NULL DEFAULT now(),
    quantity_in      INTEGER NOT NULL CHECK (quantity_in > 0),
    quantity_sold    INTEGER NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT quantity_sold_within_bounds CHECK (quantity_sold >= 0 AND quantity_sold <= quantity_in)
);

CREATE TABLE outbound_entries (
    id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    parcel_id     TEXT NOT NULL REFERENCES parcels(id),
    quantity_sold INTEGER NOT NULL CHECK (quantity_sold > 0),
    sold_date     TIMESTAMPTZ NOT NULL DEFAULT now(),
    buyer_ref     TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_outbound_parcel ON outbound_entries(parcel_id);

CREATE VIEW stock_summary AS
SELECT
    gr_number,
    item_description,
    received_date,
    quantity_in,
    quantity_sold,
    (quantity_in - quantity_sold) AS quantity_remaining,
    CASE WHEN quantity_in - quantity_sold > 0 THEN true ELSE false END AS is_active
FROM parcels
ORDER BY received_date DESC;
