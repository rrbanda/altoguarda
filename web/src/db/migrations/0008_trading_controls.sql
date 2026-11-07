CREATE TABLE IF NOT EXISTS trading_controls (
  id integer PRIMARY KEY DEFAULT 1,
  gate_status text NOT NULL DEFAULT 'CLOSED',
  gate_reason text,
  gate_source text NOT NULL DEFAULT 'STARTUP',
  peak_equity numeric(14, 2),
  regime text,
  regime_as_of timestamptz,
  regime_payload jsonb,
  last_reconciliation_at timestamptz,
  last_reconciliation_clean boolean,
  quotes_as_of timestamptz,
  positions_as_of timestamptz,
  orders_as_of timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trading_controls_singleton CHECK (id = 1)
);

INSERT INTO trading_controls (id, gate_status, gate_reason, gate_source)
VALUES (1, 'CLOSED', 'Awaiting a clean reconciliation', 'STARTUP')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS job_heartbeats (
  name text PRIMARY KEY,
  last_run timestamptz,
  next_run timestamptz,
  last_result text NOT NULL DEFAULT 'UNKNOWN',
  interval_seconds integer NOT NULL DEFAULT 0
);

ALTER TABLE alerts ADD COLUMN IF NOT EXISTS dedup_key text;
CREATE UNIQUE INDEX IF NOT EXISTS alerts_dedup_key_idx ON alerts (dedup_key);
