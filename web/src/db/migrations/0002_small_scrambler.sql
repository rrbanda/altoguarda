CREATE TABLE "analysis_runs" (
	"run_id" text PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"status" text DEFAULT 'RUNNING' NOT NULL,
	"setup_type" text,
	"entry_price_hint" numeric(12, 4),
	"stop_price_hint" numeric(12, 4),
	"target_price_hint" numeric(12, 4),
	"conviction_rating" text,
	"result_payload" jsonb,
	"transcript_excerpt" text,
	"completed_phases" text[],
	"error_message" text,
	"proposal_id" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"share_token" text,
	"shared_at" timestamp with time zone,
	CONSTRAINT "analysis_runs_share_token_unique" UNIQUE("share_token")
);
--> statement-breakpoint
CREATE TABLE "blocked_trades" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"proposal_id" uuid,
	"symbol" text NOT NULL,
	"setup_type" text,
	"entry_price" numeric(12, 4),
	"stop_price" numeric(12, 4),
	"target_price" numeric(12, 4),
	"quantity" integer,
	"risk_amount" numeric(10, 2),
	"regime" text,
	"heat_before" numeric(6, 4),
	"heat_after" numeric(6, 4),
	"heat_limit" numeric(6, 4),
	"reasons" text[] DEFAULT '{}' NOT NULL,
	"checks" jsonb,
	"blocked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discover_candidates" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"company_name" text,
	"stage" text DEFAULT 'WATCHLIST' NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"base_score" integer,
	"sepa_pass_count" integer,
	"sepa_details" text,
	"setup_type" text,
	"current_price" numeric(12, 4),
	"pivot_price" numeric(12, 4),
	"distance_to_pivot_pct" numeric(6, 2),
	"volume_signal" text,
	"relative_strength" integer,
	"explanation" text,
	"setup_reasoning" text,
	"tv_consensus" text,
	"sector" text,
	"earnings_days" integer,
	"risk_note" text,
	"plan_entry" text,
	"plan_stop" text,
	"plan_target" text,
	"plan_reward_risk" numeric(6, 2),
	"plan_shares" integer,
	"plan_risk_amount" numeric(10, 2),
	"plan_risk_pct" numeric(6, 4),
	"alert_price" numeric(12, 4),
	"alert_active" boolean DEFAULT false,
	"rejection_reason" text,
	"rejected_at" timestamp with time zone,
	"sources" text[],
	"score_history" text,
	"price_history" text,
	"stage_history" text,
	"last_scan_id" uuid,
	"outcome" text,
	"outcome_price" numeric(12, 4),
	"outcome_pnl_pct" numeric(8, 4),
	"outcome_r_multiple" numeric(8, 4),
	"outcome_resolved_at" timestamp with time zone,
	"outcome_note" text,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"promoted_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_heartbeats" (
	"name" text PRIMARY KEY NOT NULL,
	"last_run" timestamp with time zone,
	"next_run" timestamp with time zone,
	"last_result" text DEFAULT 'UNKNOWN' NOT NULL,
	"interval_seconds" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"symbol" text,
	"details" jsonb NOT NULL,
	"severity" text DEFAULT 'INFO' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_snapshots" (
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
--> statement-breakpoint
CREATE TABLE "trading_controls" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"gate_status" text DEFAULT 'CLOSED' NOT NULL,
	"gate_reason" text,
	"gate_source" text DEFAULT 'STARTUP' NOT NULL,
	"peak_equity" numeric(14, 2),
	"regime" text,
	"regime_as_of" timestamp with time zone,
	"regime_payload" jsonb,
	"last_reconciliation_at" timestamp with time zone,
	"last_reconciliation_clean" boolean,
	"quotes_as_of" timestamp with time zone,
	"positions_as_of" timestamp with time zone,
	"orders_as_of" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trading_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text DEFAULT 'My Strategy' NOT NULL,
	"symbols" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"strategy" text DEFAULT 'MOMENTUM_BREAKOUT' NOT NULL,
	"risk_overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"notes" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "dedup_key" text;--> statement-breakpoint
ALTER TABLE "positions" ADD COLUMN "sector" text;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "discover_candidate_id" integer;--> statement-breakpoint
ALTER TABLE "scan_results" ADD COLUMN "action_queue" text;--> statement-breakpoint
ALTER TABLE "scan_results" ADD COLUMN "base_score" integer;--> statement-breakpoint
ALTER TABLE "scan_results" ADD COLUMN "sepa_pass_count" integer;--> statement-breakpoint
ALTER TABLE "scan_results" ADD COLUMN "pivot_price" numeric(12, 4);--> statement-breakpoint
ALTER TABLE "scan_results" ADD COLUMN "distance_to_pivot" numeric(6, 2);--> statement-breakpoint
ALTER TABLE "scan_results" ADD COLUMN "setup_reasoning" text;--> statement-breakpoint
ALTER TABLE "scan_runs" ADD COLUMN "regime_data" text;--> statement-breakpoint
ALTER TABLE "scan_runs" ADD COLUMN "qualified_count" integer;--> statement-breakpoint
ALTER TABLE "scan_runs" ADD COLUMN "universe_size" integer;--> statement-breakpoint
ALTER TABLE "scan_runs" ADD COLUMN "scan_duration_ms" integer;--> statement-breakpoint
ALTER TABLE "trade_reflections" ADD COLUMN "retry_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "trade_reflections" ADD COLUMN "failed_reason" text;--> statement-breakpoint
ALTER TABLE "watchlist" ADD COLUMN "source" text DEFAULT 'MANUAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "watchlist" ADD COLUMN "discover_candidate_id" integer;--> statement-breakpoint
CREATE INDEX "analysis_runs_symbol_idx" ON "analysis_runs" USING btree ("symbol");--> statement-breakpoint
CREATE INDEX "analysis_runs_started_idx" ON "analysis_runs" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "idx_blocked_trades_symbol" ON "blocked_trades" USING btree ("symbol");--> statement-breakpoint
CREATE INDEX "idx_blocked_trades_blocked_at" ON "blocked_trades" USING btree ("blocked_at");--> statement-breakpoint
CREATE INDEX "idx_discover_candidates_stage" ON "discover_candidates" USING btree ("stage");--> statement-breakpoint
CREATE INDEX "idx_discover_candidates_symbol" ON "discover_candidates" USING btree ("symbol");--> statement-breakpoint
CREATE INDEX "idx_discover_candidates_score" ON "discover_candidates" USING btree ("score");--> statement-breakpoint
CREATE INDEX "idx_risk_events_created" ON "risk_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_risk_events_type" ON "risk_events" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "idx_risk_snapshots_captured" ON "risk_snapshots" USING btree ("captured_at");--> statement-breakpoint
CREATE UNIQUE INDEX "alerts_dedup_key_idx" ON "alerts" USING btree ("dedup_key");--> statement-breakpoint
CREATE INDEX "idx_scan_results_action_queue" ON "scan_results" USING btree ("action_queue");