BEGIN;

-- Tidy spacing and upper-case party names on parcels (same convention as items).
UPDATE parcels
SET party_name = upper(regexp_replace(btrim(party_name), '\s+', ' ', 'g'))
WHERE party_name IS NOT NULL;
UPDATE parcels SET party_name = NULL WHERE party_name = '';

-- Rebuild the preset party list from the cleaned parcels.
DELETE FROM parties;
INSERT INTO parties (name)
SELECT DISTINCT party_name FROM parcels WHERE party_name IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS parties_name_lower_idx ON parties (lower(name));

COMMIT;
