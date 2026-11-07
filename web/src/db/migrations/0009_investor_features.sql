-- Migration 0009: Investor-readiness features
-- Pipeline track record, shareable analysis briefs

-- 1. Pipeline Track Record — outcome tracking on discover_candidates
ALTER TABLE discover_candidates
  ADD COLUMN IF NOT EXISTS outcome text,
  ADD COLUMN IF NOT EXISTS outcome_price numeric(12,4),
  ADD COLUMN IF NOT EXISTS outcome_pnl_pct numeric(8,4),
  ADD COLUMN IF NOT EXISTS outcome_r_multiple numeric(8,4),
  ADD COLUMN IF NOT EXISTS outcome_resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS outcome_note text;

COMMENT ON COLUMN discover_candidates.outcome IS 'HIT_TARGET | STOPPED_OUT | EXPIRED | STILL_ACTIVE';

CREATE INDEX IF NOT EXISTS idx_discover_candidates_outcome
  ON discover_candidates (outcome) WHERE outcome IS NOT NULL;

-- 2. Shareable Analysis Briefs — share token on analysis_runs
ALTER TABLE analysis_runs
  ADD COLUMN IF NOT EXISTS share_token text UNIQUE,
  ADD COLUMN IF NOT EXISTS shared_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_analysis_runs_share_token
  ON analysis_runs (share_token) WHERE share_token IS NOT NULL;

-- 3. Risk gate blocked trades — dedicated table for visible "why I didn't trade" log
CREATE TABLE IF NOT EXISTS blocked_trades (
  id bigserial PRIMARY KEY,
  proposal_id uuid,
  symbol text NOT NULL,
  setup_type text,
  entry_price numeric(12,4),
  stop_price numeric(12,4),
  target_price numeric(12,4),
  quantity integer,
  risk_amount numeric(10,2),
  regime text,
  heat_before numeric(6,4),
  heat_after numeric(6,4),
  heat_limit numeric(6,4),
  reasons text[] NOT NULL DEFAULT '{}',
  checks jsonb,
  blocked_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blocked_trades_symbol ON blocked_trades (symbol);
CREATE INDEX IF NOT EXISTS idx_blocked_trades_blocked_at ON blocked_trades (blocked_at);
