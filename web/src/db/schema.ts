/**
 * Altoguarda database schema — Drizzle ORM
 *
 * Mirrors the SQL from docs/02-architecture/implementation-architecture.md §1.
 * All prices use numeric(12,4) for decimal-safe arithmetic.
 */

import {
  pgTable,
  bigserial,
  bigint,
  text,
  uuid,
  timestamp,
  jsonb,
  integer,
  numeric,
  boolean,
  date,
  inet,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";

// ── Audit Events (immutable hash chain) ──

export const auditEvents = pgTable(
  "audit_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    eventId: uuid("event_id").notNull().unique().defaultRandom(),
    eventType: text("event_type").notNull(),
    timestamp: timestamp("timestamp", { withTimezone: true })
      .notNull()
      .defaultNow(),
    payload: jsonb("payload").notNull(),
    prevHash: text("prev_hash").notNull(),
    eventHash: text("event_hash").notNull(),
    source: text("source").notNull(),
  },
  (t) => [
    index("idx_audit_type").on(t.eventType),
    index("idx_audit_timestamp").on(t.timestamp),
  ]
);

// ── Proposals ──

export const proposals = pgTable("proposals", {
  proposalId: uuid("proposal_id").primaryKey().defaultRandom(),
  symbol: text("symbol").notNull(),
  companyName: text("company_name"),
  side: text("side").notNull(), // BUY | SELL
  setupType: text("setup_type").notNull(), // VCP | PULLBACK | BREAKOUT | PEAD
  entryPrice: numeric("entry_price", { precision: 12, scale: 4 }).notNull(),
  stopPrice: numeric("stop_price", { precision: 12, scale: 4 }).notNull(),
  targetPrice: numeric("target_price", { precision: 12, scale: 4 }).notNull(),
  quantity: integer("quantity").notNull(),
  riskAmount: numeric("risk_amount", { precision: 12, scale: 4 }).notNull(),
  riskPct: numeric("risk_pct", { precision: 6, scale: 4 }).notNull(),
  rewardToRisk: numeric("reward_to_risk", { precision: 6, scale: 2 }),
  planPayload: jsonb("plan_payload").notNull(),
  regimeAtPlan: text("regime_at_plan").notNull(),
  strategyVersion: text("strategy_version").notNull(),
  configHash: text("config_hash").notNull(),
  rationale: text("rationale"),
  catalyst: text("catalyst"),
  sepaScore: text("sepa_score"),
  rsRating: integer("rs_rating"),
  heatBefore: numeric("heat_before", { precision: 6, scale: 4 }),
  heatAfter: numeric("heat_after", { precision: 6, scale: 4 }),
  maxHeat: numeric("max_heat", { precision: 6, scale: 4 }),
  positionCountBefore: integer("position_count_before"),
  positionCountAfter: integer("position_count_after"),
  maxPositions: integer("max_positions"),
  sectorExposure: text("sector_exposure"),
  riskGateDecision: text("risk_gate_decision"), // ALLOW | BLOCK
  riskGateId: text("risk_gate_id"),
  // Multi-perspective analysis (inspired by TradingAgents bull/bear debate)
  bullCase: text("bull_case"),       // Bull researcher argument
  bearCase: text("bear_case"),       // Bear researcher argument
  debateSummary: text("debate_summary"), // Research manager synthesis
  riskAssessment: jsonb("risk_assessment"), // 3-way risk: {aggressive, conservative, neutral}
  analystReports: jsonb("analyst_reports"), // {technical, fundamental, sentiment, news}
  confidence: text("confidence"),    // HIGH | MEDIUM | LOW
  timeHorizon: text("time_horizon"), // e.g. "5-10 days"
  // 5-tier analyst conviction rating (S&P/Morningstar standard)
  convictionRating: text("conviction_rating"), // STRONG_BUY | BUY | HOLD | SELL | STRONG_SELL
  instrumentIdentity: jsonb("instrument_identity"), // {companyName, sector, industry, exchange, marketCap}
  portfolioContextAtPlan: jsonb("portfolio_context_at_plan"), // holdings snapshot at analysis time
  pastLessonsUsed: jsonb("past_lessons_used"), // reflections injected into analysis
  analysisMetadata: jsonb("analysis_metadata"), // run settings: model, skill version, data sources
  strategyAtPlan: text("strategy_at_plan"),
  /** Discover pipeline link (AR-F02 Phase E). Nullable — not all proposals originate in Discover. */
  discoverCandidateId: integer("discover_candidate_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("PENDING"),
  // PENDING | APPROVED | REJECTED | EXPIRED | EXECUTED | CANCELED | BLOCKED
});

// ── Approvals ──

export const approvals = pgTable("approvals", {
  approvalId: uuid("approval_id").primaryKey().defaultRandom(),
  proposalId: uuid("proposal_id")
    .notNull()
    .references(() => proposals.proposalId),
  approvalHash: text("approval_hash").notNull(),
  approvedBy: text("approved_by").notNull(),
  signature: text("signature"), // Ed25519 for LIVE mode
  approvedAt: timestamp("approved_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  status: text("status").notNull().default("ACTIVE"),
  // ACTIVE | CONSUMED | EXPIRED | REVOKED | DRIFT_INVALIDATED
});

// ── Orders ──

export const orders = pgTable(
  "orders",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    clientOrderId: text("client_order_id").notNull().unique(),
    brokerOrderId: text("broker_order_id"),
    proposalId: uuid("proposal_id").references(() => proposals.proposalId),
    approvalId: uuid("approval_id").references(() => approvals.approvalId),
    symbol: text("symbol").notNull(),
    side: text("side").notNull(), // BUY | SELL
    orderType: text("order_type").notNull(), // MARKET | LIMIT | STOP | STOP_LIMIT
    quantity: integer("quantity").notNull(),
    filledQty: integer("filled_qty").notNull().default(0),
    limitPrice: numeric("limit_price", { precision: 12, scale: 4 }),
    stopPrice: numeric("stop_price", { precision: 12, scale: 4 }),
    avgFillPrice: numeric("avg_fill_price", { precision: 12, scale: 4 }),
    timeInForce: text("time_in_force").notNull(), // DAY | GTC | IOC | GTD
    broker: text("broker").notNull(), // ibkr | schwab
    accountId: text("account_id").notNull(),
    mode: text("mode").notNull(), // PAPER | LIVE
    parentOrderId: bigint("parent_order_id", { mode: "number" }),
    bracketRole: text("bracket_role"), // ENTRY | STOP_LOSS | TAKE_PROFIT
    status: text("status").notNull().default("PENDING_NEW"),
    filledAt: timestamp("filled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    managedBy: text("managed_by").notNull().default("altoguarda"),
    version: integer("version").notNull().default(0), // optimistic locking
  },
  (t) => [
    index("idx_orders_symbol").on(t.symbol),
    index("idx_orders_status").on(t.status),
    index("idx_orders_client_id").on(t.clientOrderId),
  ]
);

// ── Write-Ahead Log (crash recovery) ──

export const orderWal = pgTable("order_wal", {
  walId: bigserial("wal_id", { mode: "number" }).primaryKey(),
  clientOrderId: text("client_order_id").notNull(),
  intent: text("intent").notNull(), // SUBMIT | CANCEL | REPLACE
  payload: jsonb("payload").notNull(),
  writtenAt: timestamp("written_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  brokerResponse: jsonb("broker_response"),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  reconciled: boolean("reconciled").notNull().default(false),
  reconciledAt: timestamp("reconciled_at", { withTimezone: true }),
});

// ── Positions ──

export const positions = pgTable(
  "positions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    symbol: text("symbol").notNull(),
    companyName: text("company_name"),
    quantity: integer("quantity").notNull(),
    avgEntryPrice: numeric("avg_entry_price", {
      precision: 12,
      scale: 4,
    }).notNull(),
    currentPrice: numeric("current_price", { precision: 12, scale: 4 }),
    entryOrderId: bigserial("entry_order_id", { mode: "number" }),
    stopOrderId: bigserial("stop_order_id", { mode: "number" }),
    targetOrderId: bigserial("target_order_id", { mode: "number" }),
    proposalId: uuid("proposal_id").references(() => proposals.proposalId),
    setupType: text("setup_type").notNull(),
    sector: text("sector"),
    entryDate: date("entry_date").notNull(),
    regimeAtEntry: text("regime_at_entry").notNull(),
    initialRisk: numeric("initial_risk", { precision: 12, scale: 4 }).notNull(),
    currentStop: numeric("current_stop", { precision: 12, scale: 4 }).notNull(),
    stopMethod: text("stop_method").notNull().default("INITIAL"),
    // INITIAL | TRAILING | BREAKEVEN
    targetPrice: numeric("target_price", { precision: 12, scale: 4 }),
    timeStopDays: integer("time_stop_days"),
    status: text("status").notNull().default("OPEN"),
    // OPEN | CLOSED | PARTIAL
    exitPrice: numeric("exit_price", { precision: 12, scale: 4 }),
    exitDate: date("exit_date"),
    exitReason: text("exit_reason"),
    rMultiple: numeric("r_multiple", { precision: 8, scale: 4 }),
    managedBy: text("managed_by").notNull().default("altoguarda"),
    broker: text("broker").notNull(),
    accountId: text("account_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_positions_status").on(t.status),
    index("idx_positions_symbol").on(t.symbol),
  ]
);

// ── Journal Entries ──

export const journalEntries = pgTable("journal_entries", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  positionId: bigserial("position_id", { mode: "number" }),
  symbol: text("symbol").notNull(),
  setupType: text("setup_type").notNull(),
  entryDate: date("entry_date"),
  exitDate: date("exit_date"),
  entryPrice: numeric("entry_price", { precision: 12, scale: 4 }),
  exitPrice: numeric("exit_price", { precision: 12, scale: 4 }),
  rMultiple: numeric("r_multiple", { precision: 8, scale: 4 }),
  entryRationale: text("entry_rationale"),
  exitAnalysis: text("exit_analysis"),
  lessons: text("lessons"),
  ruleAdherence: jsonb("rule_adherence"),
  tags: text("tags").array(),
  wouldTakeAgain: text("would_take_again"), // YES | NO | MAYBE
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── Trade Reflections (memory + learning loop from TradingAgents pattern) ──

export const tradeReflections = pgTable(
  "trade_reflections",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    positionId: bigserial("position_id", { mode: "number" }),
    proposalId: uuid("proposal_id"),
    symbol: text("symbol").notNull(),
    tradeDate: date("trade_date").notNull(),
    // The original decision context
    setupType: text("setup_type"),
    entryPrice: numeric("entry_price", { precision: 12, scale: 4 }),
    exitPrice: numeric("exit_price", { precision: 12, scale: 4 }),
    holdingDays: integer("holding_days"),
    // Realized outcomes
    rawReturn: numeric("raw_return", { precision: 8, scale: 4 }), // decimal, e.g. 0.035 = +3.5%
    alphaReturn: numeric("alpha_return", { precision: 8, scale: 4 }), // vs SPY
    rMultiple: numeric("r_multiple", { precision: 8, scale: 4 }),
    // LLM-generated reflection (2-4 sentences, like TradingAgents)
    reflection: text("reflection"),
    // What the original thesis was and whether outcome confirmed it
    originalThesis: text("original_thesis"),
    thesisOutcome: text("thesis_outcome"), // CONFIRMED | PARTIAL | INVALIDATED | INCONCLUSIVE
    // Specific lesson for future trades
    lesson: text("lesson"),
    // Settlement context
    benchmarkSymbol: text("benchmark_symbol").default("SPY"),
    benchmarkReturn: numeric("benchmark_return", { precision: 8, scale: 4 }),
    entryDate: date("entry_date"),
    exitDate: date("exit_date"),
    exitReason: text("exit_reason"),
    convictionAtEntry: text("conviction_at_entry"),
    // Status
    status: text("status").notNull().default("PENDING"), // PENDING | SETTLED | FAILED
    settledAt: timestamp("settled_at", { withTimezone: true }),
    retryCount: integer("retry_count").notNull().default(0),
    failedReason: text("failed_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_trade_reflections_symbol").on(t.symbol),
    index("idx_trade_reflections_status").on(t.status),
  ]
);

// ── Watchlist ──

export const watchlist = pgTable("watchlist", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  symbol: text("symbol").notNull().unique(),
  companyName: text("company_name"),
  setupType: text("setup_type"),
  buyPoint: numeric("buy_point", { precision: 12, scale: 4 }),
  alertPrice: numeric("alert_price", { precision: 12, scale: 4 }),
  currentPrice: numeric("current_price", { precision: 12, scale: 4 }),
  distancePct: numeric("distance_pct", { precision: 6, scale: 2 }),
  notes: text("notes"),
  addedAt: timestamp("added_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  status: text("status").notNull().default("MONITORING"),
  // MONITORING | APPROACHING | IN_ZONE | TRIGGERED | EXPIRED | REMOVED
  source: text("source").notNull().default("MANUAL"),
  // AGENT_SCAN | MANUAL
  discoverCandidateId: integer("discover_candidate_id"),
});

// ── Alerts ──

export const alerts = pgTable("alerts", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  severity: text("severity").notNull(), // CRITICAL | WARNING | INFO
  category: text("category").notNull(), // TRADE | RISK | DATA | SYSTEM | WATCHLIST
  title: text("title").notNull(),
  message: text("message").notNull(),
  symbol: text("symbol"),
  actionLabel: text("action_label"),
  actionHref: text("action_href"),
  acknowledged: boolean("acknowledged").notNull().default(false),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  dedupKey: text("dedup_key"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (t) => [uniqueIndex("alerts_dedup_key_idx").on(t.dedupKey)]);

// ── Scan Results (Discovery candidates) ──

export const scanResults = pgTable(
  "scan_results",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    scanId: uuid("scan_id").notNull(),
    symbol: text("symbol").notNull(),
    companyName: text("company_name"),
    score: integer("score").notNull(),
    rank: integer("rank").notNull(),
    setupType: text("setup_type").notNull(),
    currentPrice: numeric("current_price", { precision: 12, scale: 4 }),
    entryZone: text("entry_zone"),
    stopArea: text("stop_area"),
    targetArea: text("target_area"),
    rewardToRisk: numeric("reward_to_risk", { precision: 6, scale: 2 }),
    volumeSignal: text("volume_signal"), // ACCUMULATION | DISTRIBUTION | NEUTRAL
    relativeStrength: integer("relative_strength"),
    sector: text("sector"),
    earningsDays: integer("earnings_days"),
    scansMatched: text("scans_matched").array(),
    riskNote: text("risk_note"),
    trendStatus: text("trend_status"),
    actionQueue: text("action_queue"), // ACTIONABLE | SETTING_UP | EARLY_STAGE | EXTENDED | DAMAGED
    baseScore: integer("base_score"), // Deterministic 0-55 score from scoring engine
    sepaPassCount: integer("sepa_pass_count"), // 0-8 SEPA criteria passed
    pivotPrice: numeric("pivot_price", { precision: 12, scale: 4 }),
    distanceToPivot: numeric("distance_to_pivot", { precision: 6, scale: 2 }), // % away
    setupReasoning: text("setup_reasoning"), // Agent's qualitative assessment
    dataTimestamp: timestamp("data_timestamp", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_scan_results_scan_id").on(t.scanId),
    index("idx_scan_results_score").on(t.score),
    index("idx_scan_results_action_queue").on(t.actionQueue),
  ]
);

export const scanRuns = pgTable("scan_runs", {
  scanId: uuid("scan_id").primaryKey().defaultRandom(),
  status: text("status").notNull().default("RUNNING"),
  // RUNNING | COMPLETED | FAILED | NO_TRADE
  regime: text("regime"),
  regimeData: text("regime_data"), // Full JSON regime assessment
  candidateCount: integer("candidate_count"),
  qualifiedCount: integer("qualified_count"), // Candidates that passed pre-filter
  universeSize: integer("universe_size"), // Total universe before filtering
  noTradeReason: text("no_trade_reason"),
  triggeredBy: text("triggered_by").notNull().default("user"),
  scanDurationMs: integer("scan_duration_ms"),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

// ── Analysis runs (AR-F03/F05 — OD-AN-03 persistence) ──
// Committee deliberation artifacts. Proposals are created only on user Draft Plan (OD-AN-01).

export const analysisRuns = pgTable(
  "analysis_runs",
  {
    runId: text("run_id").primaryKey(),
    symbol: text("symbol").notNull(),
    status: text("status").notNull().default("RUNNING"),
    // RUNNING | COMPLETED | FAILED | CANCELED | REVIEW
    setupType: text("setup_type"),
    entryPriceHint: numeric("entry_price_hint", { precision: 12, scale: 4 }),
    stopPriceHint: numeric("stop_price_hint", { precision: 12, scale: 4 }),
    targetPriceHint: numeric("target_price_hint", { precision: 12, scale: 4 }),
    convictionRating: text("conviction_rating"),
    // STRONG_BUY | BUY | HOLD | SELL | STRONG_SELL | REVIEW
    resultPayload: jsonb("result_payload"),
    transcriptExcerpt: text("transcript_excerpt"),
    completedPhases: text("completed_phases").array(),
    errorMessage: text("error_message"),
    proposalId: uuid("proposal_id"),
    source: text("source").default("manual"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Shareable briefs
    shareToken: text("share_token").unique(),
    sharedAt: timestamp("shared_at", { withTimezone: true }),
  },
  (t) => [
    index("analysis_runs_symbol_idx").on(t.symbol),
    index("analysis_runs_started_idx").on(t.startedAt),
  ]
);

// ── Discover Pipeline Candidates ──
// The persistent three-stage pipeline: WATCHLIST → ON_DECK → ACTIONABLE

export const discoverCandidates = pgTable(
  "discover_candidates",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    symbol: text("symbol").notNull(),
    companyName: text("company_name"),

    // Pipeline stage
    stage: text("stage").notNull().default("WATCHLIST"),
    // WATCHLIST | ON_DECK | ACTIONABLE | EXECUTED | REJECTED

    // Scoring (deterministic, from scoring-engine.ts)
    score: integer("score").notNull().default(0),
    baseScore: integer("base_score"), // 0-55 deterministic
    sepaPassCount: integer("sepa_pass_count"), // 0-8
    sepaDetails: text("sepa_details"), // JSON: per-criterion pass/fail with values

    // Setup (from agent or deterministic)
    setupType: text("setup_type"), // VCP | PULLBACK | BREAKOUT | RS_LEADER | null
    currentPrice: numeric("current_price", { precision: 12, scale: 4 }),
    pivotPrice: numeric("pivot_price", { precision: 12, scale: 4 }),
    distanceToPivotPct: numeric("distance_to_pivot_pct", { precision: 6, scale: 2 }),
    volumeSignal: text("volume_signal"), // ACCUMULATION | DISTRIBUTION | NEUTRAL
    relativeStrength: integer("relative_strength"), // 0-99

    // Agent enrichment
    explanation: text("explanation"), // Plain-English paragraph from agent Job 1
    setupReasoning: text("setup_reasoning"), // Why this setup classification
    tvConsensus: text("tv_consensus"), // STRONG_BUY / BUY / NEUTRAL / SELL / STRONG_SELL
    sector: text("sector"),
    earningsDays: integer("earnings_days"),
    riskNote: text("risk_note"),

    // Trade plan (set by trader or suggested by agent)
    planEntry: text("plan_entry"), // e.g. "$375-$380"
    planStop: text("plan_stop"), // e.g. "$352"
    planTarget: text("plan_target"), // e.g. "$420"
    planRewardRisk: numeric("plan_reward_risk", { precision: 6, scale: 2 }),
    planShares: integer("plan_shares"),
    planRiskAmount: numeric("plan_risk_amount", { precision: 10, scale: 2 }),
    planRiskPct: numeric("plan_risk_pct", { precision: 6, scale: 4 }),

    // Alert
    alertPrice: numeric("alert_price", { precision: 12, scale: 4 }),
    alertActive: boolean("alert_active").default(false),

    // Rejection
    rejectionReason: text("rejection_reason"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),

    // Lifecycle tracking
    sources: text("sources").array(), // Which scan sources flagged this stock
    scoreHistory: text("score_history"), // JSON array: [{date, score}]
    /** Last ~20 daily closes for card sparklines: [{date, close}] */
    priceHistory: text("price_history"),
    stageHistory: text("stage_history"), // JSON array: [{date, from, to}]
    lastScanId: uuid("last_scan_id"), // Links to scan_runs for provenance

    // Outcome tracking (pipeline track record)
    outcome: text("outcome"), // HIT_TARGET | STOPPED_OUT | EXPIRED | STILL_ACTIVE
    outcomePrice: numeric("outcome_price", { precision: 12, scale: 4 }),
    outcomePnlPct: numeric("outcome_pnl_pct", { precision: 8, scale: 4 }),
    outcomeRMultiple: numeric("outcome_r_multiple", { precision: 8, scale: 4 }),
    outcomeResolvedAt: timestamp("outcome_resolved_at", { withTimezone: true }),
    outcomeNote: text("outcome_note"),

    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
    promotedAt: timestamp("promoted_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_discover_candidates_stage").on(t.stage),
    index("idx_discover_candidates_symbol").on(t.symbol),
    index("idx_discover_candidates_score").on(t.score),
  ]
);

// ── Blocked Trades (risk gate "why I didn't trade" log) ──

export const blockedTrades = pgTable(
  "blocked_trades",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    proposalId: uuid("proposal_id"),
    symbol: text("symbol").notNull(),
    setupType: text("setup_type"),
    entryPrice: numeric("entry_price", { precision: 12, scale: 4 }),
    stopPrice: numeric("stop_price", { precision: 12, scale: 4 }),
    targetPrice: numeric("target_price", { precision: 12, scale: 4 }),
    quantity: integer("quantity"),
    riskAmount: numeric("risk_amount", { precision: 10, scale: 2 }),
    regime: text("regime"),
    heatBefore: numeric("heat_before", { precision: 6, scale: 4 }),
    heatAfter: numeric("heat_after", { precision: 6, scale: 4 }),
    heatLimit: numeric("heat_limit", { precision: 6, scale: 4 }),
    reasons: text("reasons").array().notNull().default([]),
    checks: jsonb("checks"),
    blockedAt: timestamp("blocked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_blocked_trades_symbol").on(t.symbol),
    index("idx_blocked_trades_blocked_at").on(t.blockedAt),
  ]
);

// ── Config Snapshots ──

export const configSnapshots = pgTable("config_snapshots", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  version: text("version").notNull(),
  configHash: text("config_hash").notNull(),
  configContent: text("config_content").notNull(),
  changedBy: text("changed_by").notNull(),
  changeReason: text("change_reason"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── Trading Plans (user-defined universe + risk overrides) ──

export const tradingPlans = pgTable("trading_plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().default("My Strategy"),
  symbols: jsonb("symbols").notNull().default([]),
  strategy: text("strategy").notNull().default("MOMENTUM_BREAKOUT"),
  automationLevel: text("automation_level").notNull().default("assisted"),
  byosConfig: jsonb("byos_config"),
  riskOverrides: jsonb("risk_overrides").notNull().default({}),
  traderProfile: jsonb("trader_profile").notNull().default({}),
  notes: text("notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── Reconciliation Runs ──

export const reconciliationRuns = pgTable("reconciliation_runs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  runType: text("run_type").notNull(), // STARTUP | PERIODIC | EOD | MANUAL
  broker: text("broker").notNull(),
  positionsMatch: boolean("positions_match").notNull(),
  ordersMatch: boolean("orders_match").notNull(),
  cashMatch: boolean("cash_match").notNull(),
  discrepancies: jsonb("discrepancies"),
  resolved: boolean("resolved").notNull().default(false),
  runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Briefings (agent-generated reports) ──

export const briefings = pgTable(
  "briefings",
  {
    briefingId: uuid("briefing_id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    // MORNING | EOD | WEEKLY | MONTHLY | QUARTERLY
    targetDate: date("target_date").notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    hermesSessionId: text("hermes_session_id"),
    regime: text("regime"),
    summary: text("summary"),
    sections: jsonb("sections").notNull(),
    // [{title: string, content: string, status?: "OK"|"WARNING"|"CRITICAL"}]
    actionItems: jsonb("action_items"),
    // string[]
    metadata: jsonb("metadata"),
    // raw market data snapshot: SPY, VIX, breadth, etc.
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_briefings_type_date").on(t.type, t.targetDate),
    index("idx_briefings_generated").on(t.generatedAt),
  ]
);

// ── Sessions (legacy passphrase auth — kept for migration) ──

export const sessions = pgTable("sessions", {
  sessionId: text("session_id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: inet("ip_address"),
  userAgent: text("user_agent"),
});

// ── Auth.js (NextAuth v5) tables ──

export const authUsers = pgTable("auth_users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
});

export const authAccounts = pgTable(
  "auth_accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [
    primaryKey({
      columns: [account.provider, account.providerAccountId],
    }),
  ]
);

export const authSessions = pgTable("auth_sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

// ── Risk Snapshots (periodic portfolio risk state) ──

export const riskSnapshots = pgTable(
  "risk_snapshots",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    capturedAt: timestamp("captured_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    equity: numeric("equity", { precision: 14, scale: 2 }).notNull(),
    peakEquity: numeric("peak_equity", { precision: 14, scale: 2 }).notNull(),
    heat: numeric("heat", { precision: 8, scale: 6 }).notNull(),
    heatLimit: numeric("heat_limit", { precision: 8, scale: 6 }).notNull(),
    dailyPnl: numeric("daily_pnl", { precision: 12, scale: 2 }),
    dailyPnlPct: numeric("daily_pnl_pct", { precision: 8, scale: 6 }),
    drawdownPct: numeric("drawdown_pct", { precision: 8, scale: 6 }).notNull(),
    positionCount: integer("position_count").notNull(),
    regime: text("regime").notNull(),
    buyingPower: numeric("buying_power", { precision: 14, scale: 2 }),
    breakerDailyLoss: text("breaker_daily_loss").notNull().default("OK"),
    breakerDrawdown: text("breaker_drawdown").notNull().default("OK"),
    breakerHeat: text("breaker_heat").notNull().default("OK"),
    breakerPositions: text("breaker_positions").notNull().default("OK"),
    positionDetails: jsonb("position_details"),
    sectorExposure: jsonb("sector_exposure"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("idx_risk_snapshots_captured").on(t.capturedAt)]
);

// ── Risk Events (gate decisions, breaker trips, regime changes) ──

export const riskEvents = pgTable(
  "risk_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    eventType: text("event_type").notNull(),
    symbol: text("symbol"),
    details: jsonb("details").notNull(),
    severity: text("severity").notNull().default("INFO"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_risk_events_created").on(t.createdAt),
    index("idx_risk_events_type").on(t.eventType),
  ]
);

// ── Trading controls (singleton decision row) ──
// Redis is not the authority for these values. A missing row means CLOSED.

export const tradingControls = pgTable("trading_controls", {
  id: integer("id").primaryKey().default(1),
  gateStatus: text("gate_status").notNull().default("CLOSED"),
  gateReason: text("gate_reason"),
  gateSource: text("gate_source").notNull().default("STARTUP"),
  peakEquity: numeric("peak_equity", { precision: 14, scale: 2 }),
  regime: text("regime"),
  regimeAsOf: timestamp("regime_as_of", { withTimezone: true }),
  regimePayload: jsonb("regime_payload"),
  lastReconciliationAt: timestamp("last_reconciliation_at", { withTimezone: true }),
  lastReconciliationClean: boolean("last_reconciliation_clean"),
  quotesAsOf: timestamp("quotes_as_of", { withTimezone: true }),
  positionsAsOf: timestamp("positions_as_of", { withTimezone: true }),
  ordersAsOf: timestamp("orders_as_of", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const jobHeartbeats = pgTable("job_heartbeats", {
  name: text("name").primaryKey(),
  lastRun: timestamp("last_run", { withTimezone: true }),
  nextRun: timestamp("next_run", { withTimezone: true }),
  lastResult: text("last_result").notNull().default("UNKNOWN"),
  intervalSeconds: integer("interval_seconds").notNull().default(0),
});

// ── Auth (next-auth) ──

export const authVerificationTokens = pgTable(
  "auth_verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => [
    primaryKey({
      columns: [vt.identifier, vt.token],
    }),
  ]
);
