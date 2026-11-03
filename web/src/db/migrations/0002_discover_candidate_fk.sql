ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "discover_candidate_id" integer;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_proposals_discover_candidate" ON "proposals" ("discover_candidate_id");
