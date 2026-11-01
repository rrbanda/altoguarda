CREATE TABLE "alerts" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"severity" text NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"symbol" text,
	"action_label" text,
	"action_href" text,
	"acknowledged" boolean DEFAULT false NOT NULL,
	"acknowledged_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "approvals" (
	"approval_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"approval_hash" text NOT NULL,
	"approved_by" text NOT NULL,
	"signature" text,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"status" text DEFAULT 'ACTIVE' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"event_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"event_type" text NOT NULL,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"payload" jsonb NOT NULL,
	"prev_hash" text NOT NULL,
	"event_hash" text NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "audit_events_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "config_snapshots" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"version" text NOT NULL,
	"config_hash" text NOT NULL,
	"config_content" text NOT NULL,
	"changed_by" text NOT NULL,
	"change_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal_entries" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"position_id" bigserial NOT NULL,
	"symbol" text NOT NULL,
	"setup_type" text NOT NULL,
	"entry_date" date,
	"exit_date" date,
	"entry_price" numeric(12, 4),
	"exit_price" numeric(12, 4),
	"r_multiple" numeric(8, 4),
	"entry_rationale" text,
	"exit_analysis" text,
	"lessons" text,
	"rule_adherence" jsonb,
	"tags" text[],
	"would_take_again" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_wal" (
	"wal_id" bigserial PRIMARY KEY NOT NULL,
	"client_order_id" text NOT NULL,
	"intent" text NOT NULL,
	"payload" jsonb NOT NULL,
	"written_at" timestamp with time zone DEFAULT now() NOT NULL,
	"broker_response" jsonb,
	"responded_at" timestamp with time zone,
	"reconciled" boolean DEFAULT false NOT NULL,
	"reconciled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"client_order_id" text NOT NULL,
	"broker_order_id" text,
	"proposal_id" uuid,
	"approval_id" uuid,
	"symbol" text NOT NULL,
	"side" text NOT NULL,
	"order_type" text NOT NULL,
	"quantity" integer NOT NULL,
	"filled_qty" integer DEFAULT 0 NOT NULL,
	"limit_price" numeric(12, 4),
	"stop_price" numeric(12, 4),
	"avg_fill_price" numeric(12, 4),
	"time_in_force" text NOT NULL,
	"broker" text NOT NULL,
	"account_id" text NOT NULL,
	"mode" text NOT NULL,
	"parent_order_id" bigserial NOT NULL,
	"bracket_role" text,
	"status" text DEFAULT 'PENDING_NEW' NOT NULL,
	"filled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"managed_by" text DEFAULT 'altoguarda' NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "orders_client_order_id_unique" UNIQUE("client_order_id")
);
--> statement-breakpoint
CREATE TABLE "positions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"company_name" text,
	"quantity" integer NOT NULL,
	"avg_entry_price" numeric(12, 4) NOT NULL,
	"current_price" numeric(12, 4),
	"entry_order_id" bigserial NOT NULL,
	"stop_order_id" bigserial NOT NULL,
	"target_order_id" bigserial NOT NULL,
	"proposal_id" uuid,
	"setup_type" text NOT NULL,
	"entry_date" date NOT NULL,
	"regime_at_entry" text NOT NULL,
	"initial_risk" numeric(12, 4) NOT NULL,
	"current_stop" numeric(12, 4) NOT NULL,
	"stop_method" text DEFAULT 'INITIAL' NOT NULL,
	"target_price" numeric(12, 4),
	"time_stop_days" integer,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"exit_price" numeric(12, 4),
	"exit_date" date,
	"exit_reason" text,
	"r_multiple" numeric(8, 4),
	"managed_by" text DEFAULT 'altoguarda' NOT NULL,
	"broker" text NOT NULL,
	"account_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "proposals" (
	"proposal_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"symbol" text NOT NULL,
	"company_name" text,
	"side" text NOT NULL,
	"setup_type" text NOT NULL,
	"entry_price" numeric(12, 4) NOT NULL,
	"stop_price" numeric(12, 4) NOT NULL,
	"target_price" numeric(12, 4) NOT NULL,
	"quantity" integer NOT NULL,
	"risk_amount" numeric(12, 4) NOT NULL,
	"risk_pct" numeric(6, 4) NOT NULL,
	"reward_to_risk" numeric(6, 2),
	"plan_payload" jsonb NOT NULL,
	"regime_at_plan" text NOT NULL,
	"strategy_version" text NOT NULL,
	"config_hash" text NOT NULL,
	"rationale" text,
	"catalyst" text,
	"sepa_score" text,
	"rs_rating" integer,
	"heat_before" numeric(6, 4),
	"heat_after" numeric(6, 4),
	"max_heat" numeric(6, 4),
	"position_count_before" integer,
	"position_count_after" integer,
	"max_positions" integer,
	"sector_exposure" text,
	"risk_gate_decision" text,
	"risk_gate_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reconciliation_runs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_type" text NOT NULL,
	"broker" text NOT NULL,
	"positions_match" boolean NOT NULL,
	"orders_match" boolean NOT NULL,
	"cash_match" boolean NOT NULL,
	"discrepancies" jsonb,
	"resolved" boolean DEFAULT false NOT NULL,
	"run_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"session_id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" "inet",
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "watchlist" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"company_name" text,
	"setup_type" text,
	"buy_point" numeric(12, 4),
	"alert_price" numeric(12, 4),
	"current_price" numeric(12, 4),
	"distance_pct" numeric(6, 2),
	"notes" text,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"status" text DEFAULT 'MONITORING' NOT NULL,
	CONSTRAINT "watchlist_symbol_unique" UNIQUE("symbol")
);
--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_proposal_id_proposals_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("proposal_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_proposal_id_proposals_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("proposal_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_approval_id_approvals_approval_id_fk" FOREIGN KEY ("approval_id") REFERENCES "public"."approvals"("approval_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_proposal_id_proposals_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("proposal_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_type" ON "audit_events" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "idx_audit_timestamp" ON "audit_events" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "idx_orders_symbol" ON "orders" USING btree ("symbol");--> statement-breakpoint
CREATE INDEX "idx_orders_status" ON "orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_orders_client_id" ON "orders" USING btree ("client_order_id");--> statement-breakpoint
CREATE INDEX "idx_positions_status" ON "positions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_positions_symbol" ON "positions" USING btree ("symbol");