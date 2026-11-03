/**
 * One-shot ops: rehydrate active Discover candidates with latest quality floors.
 * Usage (from web/): npx tsx scripts/ops-rehydrate-clean.mts
 */
import { Client } from "pg";
import { rehydrateActiveCandidates } from "../src/lib/services/candidate-rehydrate.ts";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL required");

  const before = new Client({ connectionString: url });
  await before.connect();
  const pre = await before.query<{
    symbol: string;
    stage: string;
    px: number | null;
    dist: number | null;
  }>(`
    SELECT symbol, stage, current_price::float AS px,
           distance_to_pivot_pct::float AS dist
    FROM discover_candidates
    WHERE stage IN ('WATCHLIST','ON_DECK','ACTIONABLE')
    ORDER BY symbol`);
  console.log("BEFORE active=", pre.rows.length);
  const junk = pre.rows.filter(
    (r) => (r.px != null && r.px < 5) || (r.dist != null && Math.abs(r.dist) > 35)
  );
  console.log("junk_candidates", junk);
  await before.end();

  const result = await rehydrateActiveCandidates();
  console.log("REHYDRATE", result);

  const after = new Client({ connectionString: url });
  await after.connect();
  const post = await after.query(
    `SELECT stage, count(*)::int AS n
     FROM discover_candidates
     WHERE stage IN ('WATCHLIST','ON_DECK','ACTIONABLE')
     GROUP BY stage ORDER BY stage`
  );
  console.log("AFTER_STAGES", post.rows);
  const left = await after.query(
    `SELECT symbol, stage, current_price, distance_to_pivot_pct
     FROM discover_candidates
     WHERE stage IN ('WATCHLIST','ON_DECK','ACTIONABLE')
       AND (
         (current_price IS NOT NULL AND current_price::float < 5)
         OR (distance_to_pivot_pct IS NOT NULL AND abs(distance_to_pivot_pct::float) > 35)
       )`
  );
  console.log("JUNK_REMAINING", left.rows);
  await after.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
