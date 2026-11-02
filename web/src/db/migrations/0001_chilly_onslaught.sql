CREATE TABLE "auth_accounts" (
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"provider_account_id" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	CONSTRAINT "auth_accounts_provider_provider_account_id_pk" PRIMARY KEY("provider","provider_account_id")
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"session_token" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"expires" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"email" text,
	"email_verified" timestamp,
	"image" text,
	CONSTRAINT "auth_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "auth_verification_tokens" (
	"identifier" text NOT NULL,
	"token" text NOT NULL,
	"expires" timestamp NOT NULL,
	CONSTRAINT "auth_verification_tokens_identifier_token_pk" PRIMARY KEY("identifier","token")
);
--> statement-breakpoint
CREATE TABLE "briefings" (
	"briefing_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"target_date" date NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"hermes_session_id" text,
	"regime" text,
	"summary" text,
	"sections" jsonb NOT NULL,
	"action_items" jsonb,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scan_results" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"scan_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"company_name" text,
	"score" integer NOT NULL,
	"rank" integer NOT NULL,
	"setup_type" text NOT NULL,
	"current_price" numeric(12, 4),
	"entry_zone" text,
	"stop_area" text,
	"target_area" text,
	"reward_to_risk" numeric(6, 2),
	"volume_signal" text,
	"relative_strength" integer,
	"sector" text,
	"earnings_days" integer,
	"scans_matched" text[],
	"risk_note" text,
	"trend_status" text,
	"data_timestamp" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scan_runs" (
	"scan_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" text DEFAULT 'RUNNING' NOT NULL,
	"regime" text,
	"candidate_count" integer,
	"no_trade_reason" text,
	"triggered_by" text DEFAULT 'user' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "trade_reflections" (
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
	"benchmark_symbol" text DEFAULT 'SPY',
	"benchmark_return" numeric(8, 4),
	"entry_date" date,
	"exit_date" date,
	"exit_reason" text,
	"conviction_at_entry" text,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "bull_case" text;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "bear_case" text;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "debate_summary" text;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "risk_assessment" jsonb;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "analyst_reports" jsonb;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "confidence" text;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "time_horizon" text;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "conviction_rating" text;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "instrument_identity" jsonb;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "portfolio_context_at_plan" jsonb;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "past_lessons_used" jsonb;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "analysis_metadata" jsonb;--> statement-breakpoint
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_briefings_type_date" ON "briefings" USING btree ("type","target_date");--> statement-breakpoint
CREATE INDEX "idx_briefings_generated" ON "briefings" USING btree ("generated_at");--> statement-breakpoint
CREATE INDEX "idx_scan_results_scan_id" ON "scan_results" USING btree ("scan_id");--> statement-breakpoint
CREATE INDEX "idx_scan_results_score" ON "scan_results" USING btree ("score");--> statement-breakpoint
CREATE INDEX "idx_trade_reflections_symbol" ON "trade_reflections" USING btree ("symbol");--> statement-breakpoint
CREATE INDEX "idx_trade_reflections_status" ON "trade_reflections" USING btree ("status");