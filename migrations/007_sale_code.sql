CREATE SEQUENCE IF NOT EXISTS sale_code_seq;
ALTER TABLE outbound_entries ADD COLUMN sale_code TEXT;
UPDATE outbound_entries o
SET sale_code = 'S-' || lpad(n.rn::text, 5, '0')
FROM (SELECT id, row_number() OVER (ORDER BY sold_date, created_at) AS rn FROM outbound_entries) n
WHERE o.id = n.id;
SELECT setval('sale_code_seq', (SELECT count(*) FROM outbound_entries) + 1, false);
ALTER TABLE outbound_entries
  ALTER COLUMN sale_code SET DEFAULT 'S-' || lpad(nextval('sale_code_seq')::text, 5, '0'),
  ALTER COLUMN sale_code SET NOT NULL,
  ADD CONSTRAINT outbound_entries_sale_code_key UNIQUE (sale_code);
