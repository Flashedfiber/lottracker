CREATE TABLE parties (
    id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name       TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Make every supplier already recorded on an inbound parcel available in the picker.
INSERT INTO parties (name)
SELECT DISTINCT btrim(party_name)
FROM parcels
WHERE btrim(COALESCE(party_name, '')) <> ''
ON CONFLICT (name) DO NOTHING;
