CREATE TABLE IF NOT EXISTS change_logs (
    id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    action      TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id   TEXT,
    entity_ref  TEXT,
    summary     TEXT NOT NULL,
    details     JSONB
);

CREATE INDEX IF NOT EXISTS idx_change_logs_created_at
  ON change_logs (created_at DESC);
