-- Risk snapshots (periodic portfolio risk state for charting)
CREATE TABLE IF NOT EXISTS "risk_snapshots" (
  "id" bigserial PRIMARY KEY NOT NULL,
  "captured_at" timestamp with time zone DEFAULT now() NOT NULL,
  "equity" numeric(14, 2) NOT NULL,
  "peak_equity" numeric(14, 2) NOT NULL,
  "heat" numeric(8, 6) NOT NULL,
  "heat_limit" numeric(8, 6) NOT NULL,
  "daily_pnl" numeric(12, 2),
  "daily_pnl_pct" numeric(8, 6),
  "drawdown_pct" numeric(8, 6) NOT NULL,
  "position_count" integer NOT NULL,
  "regime" text NOT NULL,
  "buying_power" numeric(14, 2),
  "breaker_daily_loss" text DEFAULT 'OK' NOT NULL,
  "breaker_drawdown" text DEFAULT 'OK' NOT NULL,
  "breaker_heat" text DEFAULT 'OK' NOT NULL,
  "breaker_positions" text DEFAULT 'OK' NOT NULL,
  "position_details" jsonb,
  "sector_exposure" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_risk_snapshots_captured" ON "risk_snapshots" USING btree ("captured_at");
-- statement-breakpoint

-- Risk events (gate decisions, breaker trips, regime changes)
CREATE TABLE IF NOT EXISTS "risk_events" (
  "id" bigserial PRIMARY KEY NOT NULL,
  "event_type" text NOT NULL,
  "symbol" text,
  "details" jsonb NOT NULL,
  "severity" text DEFAULT 'INFO' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_risk_events_created" ON "risk_events" USING btree ("created_at");
-- statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_risk_events_type" ON "risk_events" USING btree ("event_type");
-- statement-breakpoint

-- Add sector column to positions
ALTER TABLE "positions" ADD COLUMN IF NOT EXISTS "sector" text;
