-- OD-AN-03: persist analysis committee runs (paper applied 2026-11-03 via oc exec)
CREATE TABLE IF NOT EXISTS "analysis_runs" (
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
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analysis_runs_symbol_idx" ON "analysis_runs" USING btree ("symbol");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analysis_runs_started_idx" ON "analysis_runs" USING btree ("started_at");
