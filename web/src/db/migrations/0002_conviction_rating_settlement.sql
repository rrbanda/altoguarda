-- 5-tier conviction rating on proposals (TradingAgents Buy/Overweight/Hold/Underweight/Sell pattern)
ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "conviction_rating" text;
-- STRONG_BUY | BUY | HOLD | UNDERWEIGHT | SELL
-- Separate from binary risk_gate_decision (ALLOW/BLOCK)

ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "instrument_identity" jsonb;
-- Deterministic identity resolution: {companyName, sector, industry, exchange, marketCap}

ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "portfolio_context_at_plan" jsonb;
-- Snapshot of holdings when analysis ran: {equity, cash, positions: [{symbol, qty, avgPrice}]}

ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "past_lessons_used" jsonb;
-- Lessons injected into analysis: [{symbol, setupType, rMultiple, thesisOutcome, lesson}]

ALTER TABLE "proposals" ADD COLUMN IF NOT EXISTS "analysis_metadata" jsonb;
-- Run settings: {modelId, skillVersion, debateRounds, dataSourcesUsed[], analysisDate}

--> statement-breakpoint

-- Settlement tracking on trade_reflections
ALTER TABLE "trade_reflections" ADD COLUMN IF NOT EXISTS "benchmark_symbol" text DEFAULT 'SPY';
ALTER TABLE "trade_reflections" ADD COLUMN IF NOT EXISTS "benchmark_return" numeric(8, 4);
ALTER TABLE "trade_reflections" ADD COLUMN IF NOT EXISTS "entry_date" date;
ALTER TABLE "trade_reflections" ADD COLUMN IF NOT EXISTS "exit_date" date;
ALTER TABLE "trade_reflections" ADD COLUMN IF NOT EXISTS "exit_reason" text;
ALTER TABLE "trade_reflections" ADD COLUMN IF NOT EXISTS "conviction_at_entry" text;
-- The conviction rating from the proposal at time of entry
