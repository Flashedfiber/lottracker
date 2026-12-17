BEGIN;

-- Parse historical "PARTY NAME <invoice/ref>" entries on sales into canonical
-- outbound_party_name + trimmed buyer_ref, skipping returns/exchanges/samples.
WITH parsed AS (
  SELECT
    id,
    upper(
      regexp_replace(
        btrim((regexp_match(btrim(buyer_ref), '^(.*?)\s+([0-9]+(?:\s*&\s*[0-9]+)?)$'))[1]),
        '\s+', ' ', 'g'
      )
    ) AS raw_party,
    btrim((regexp_match(btrim(buyer_ref), '^(.*?)\s+([0-9]+(?:\s*&\s*[0-9]+)?)$'))[2]) AS raw_ref
  FROM sales
  WHERE outbound_party_name IS NULL
    AND buyer_ref IS NOT NULL
    AND btrim(buyer_ref) <> ''
),
mapped AS (
  SELECT
    id,
    CASE raw_party
      WHEN 'AMAN CREATION'   THEN 'AMAN CREATIONS'
      WHEN 'APSAR INDIA'     THEN 'APSARA INDIA'
      WHEN 'APSARA SAREE'    THEN 'APSARA SAREES'
      WHEN 'DURGA ART'       THEN 'DURGA ARTS'
      WHEN 'DURGA SAREE'     THEN 'DURGA SAREES'
      WHEN 'FASHION APP'     THEN 'FASHION APPARELS'
      WHEN 'FASHION APPAREL' THEN 'FASHION APPARELS'
      WHEN 'GP TEXTILE'      THEN 'GP TEXTILES'
      WHEN 'RUBY FASHION'    THEN 'RUBI FASHION'
      WHEN 'VANDANA SAREE'   THEN 'VANDANA SAREES'
      WHEN 'VANDANA SARESS'  THEN 'VANDANA SAREES'
      WHEN 'VANDNA SAREES'   THEN 'VANDANA SAREES'
      WHEN 'VINOD SAREE'     THEN 'VINOD SAREES'
      WHEN 'ZAKKI HUSSAIN'   THEN 'ZAKI HUSSAIN'
      WHEN 'HK'              THEN 'HK ZARI ART'
      WHEN 'MAHI'            THEN 'MAHI FASHION'
      WHEN 'QUBA'            THEN 'QUBA CREATION'
      WHEN 'RIZVI'           THEN 'RIZVI ARTISTRY'
      WHEN 'AASIM ZARI ART'  THEN 'ASIM KHAN'
      ELSE raw_party
    END AS canonical_party,
    raw_ref
  FROM parsed
  WHERE raw_party IS NOT NULL
    AND raw_party <> 'MTC PARCEL EXCHANGE BILL NO'
),
updated_sales AS (
  UPDATE sales s
  SET outbound_party_name = m.canonical_party,
      buyer_ref = m.raw_ref
  FROM mapped m
  WHERE s.id = m.id
  RETURNING s.outbound_party_name
),
inserted_parties AS (
  INSERT INTO parties (name, party_type)
  SELECT DISTINCT outbound_party_name, 'outbound'
  FROM updated_sales
  WHERE outbound_party_name IS NOT NULL
  ON CONFLICT DO NOTHING
  RETURNING name
)
INSERT INTO change_logs (action, entity_type, entity_ref, summary, details)
SELECT
  'PARTY_ADDED',
  'party',
  'BULK_OUTBOUND_MERGE',
  format(
    'Merged and imported %s outbound parties; backfilled %s historical sales',
    (SELECT count(*) FROM inserted_parties),
    (SELECT count(*) FROM updated_sales)
  ),
  jsonb_build_object(
    'outbound_parties_added', (SELECT count(*) FROM inserted_parties),
    'sales_backfilled', (SELECT count(*) FROM updated_sales)
  )
WHERE (SELECT count(*) FROM inserted_parties) > 0
   OR (SELECT count(*) FROM updated_sales) > 0;

COMMIT;
