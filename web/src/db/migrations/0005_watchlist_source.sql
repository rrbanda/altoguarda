ALTER TABLE "watchlist" ADD COLUMN "source" text NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "watchlist" ADD COLUMN "discover_candidate_id" integer;
