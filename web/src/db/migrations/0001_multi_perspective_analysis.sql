-- Multi-perspective analysis columns on proposals (TradingAgents-inspired)
ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "bull_case" text;
ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "bear_case" text;
ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "debate_summary" text;
ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "risk_assessment" jsonb;
ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "analyst_reports" jsonb;
ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "confidence" text;
ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "time_horizon" text;

--> statement-breakpoint

-- Trade reflections table (memory + learning loop)
CREATE TABLE IF NOT EXISTS "trade_reflections" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"position_id" bigserial NOT NULL,
	"proposal_id" uuid,
	"symbol" text NOT NULL,
	"trade_date" date NOT NULL,
	"setup_type" text,
	"entry_price" numeric(12, 4),
	"exit_price" numeric(12, 4),
	"holding_days" integer,
	"raw_return" numeric(8, 4),
	"alpha_return" numeric(8, 4),
	"r_multiple" numeric(8, 4),
	"reflection" text,
	"original_thesis" text,
	"thesis_outcome" text,
	"lesson" text,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_trade_reflections_symbol" ON "trade_reflections" USING btree ("symbol");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_trade_reflections_status" ON "trade_reflections" USING btree ("status");
