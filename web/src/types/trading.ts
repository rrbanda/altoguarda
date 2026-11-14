/**
 * Core trading domain types matching docs/03-contracts/domain-model.md
 * and docs/02-architecture/implementation-architecture.md schema.
 *
 * All prices use string representation to avoid floating-point issues.
 * Conversion to number happens only at display time.
 */

// --- Enums ---

export type TradingMode = "PAPER" | "LIVE";

export type Broker = "ibkr" | "schwab";

export type OrderSide = "BUY" | "SELL";

export type OrderType = "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";

export type TimeInForce = "DAY" | "GTC" | "IOC" | "GTD";

export type OrderStatus =
  | "PENDING_NEW"
  | "ACCEPTED"
  | "PARTIALLY_FILLED"
  | "FILLED"
  | "CANCELED"
  | "EXPIRED"
  | "REJECTED"
  | "FAILED"
  | "UNKNOWN";

export type BracketRole = "ENTRY" | "STOP_LOSS" | "TAKE_PROFIT" | "CLOSE";

export type PositionStatus = "OPEN" | "CLOSED" | "PARTIAL";

export type ManagedBy = "altoguarda" | "user";

export type ProposalStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "EXPIRED"
  | "EXECUTED"
  | "CANCELED"
  | "BLOCKED";

/** 5-tier analyst conviction rating (S&P/Morningstar standard) */
export type ConvictionRating =
  | "STRONG_BUY"
  | "BUY"
  | "HOLD"
  | "SELL"
  | "STRONG_SELL";

/** Thesis outcome assessment for trade reflections */
export type ThesisOutcome =
  | "CONFIRMED"
  | "PARTIAL"
  | "INVALIDATED"
  | "INCONCLUSIVE";

/** Instrument identity resolved at analysis start */
export interface InstrumentIdentity {
  companyName: string;
  sector: string;
  industry: string;
  exchange: string;
  marketCap?: number;
}

/** Portfolio context snapshot at analysis time */
export interface PortfolioContextSnapshot {
  equity: number;
  cash: number;
  positions: Array<{
    symbol: string;
    quantity: number;
    avgPrice: number;
    currentPrice?: number;
    unrealizedPnl?: number;
  }>;
}

/** Past lesson injected into analysis */
export interface PastLesson {
  symbol: string;
  setupType: string;
  rMultiple: number;
  thesisOutcome: ThesisOutcome;
  lesson: string;
  tradeDate: string;
}

/** Analysis metadata for reproducibility */
export interface AnalysisMetadata {
  skillVersion: string;
  dataSourcesUsed: string[];
  analysisDate: string;
  debateRounds?: number;
  riskDebateRounds?: number;
}

export type ApprovalStatus =
  | "ACTIVE"
  | "CONSUMED"
  | "EXPIRED"
  | "REVOKED"
  | "DRIFT_INVALIDATED";

export type SetupType = "VCP" | "PULLBACK" | "BREAKOUT" | "PEAD";

export type MarketRegime = "RISK_ON" | "MODERATE" | "CAUTIOUS" | "OFF";

export type AutomationLevel = "manual" | "assisted" | "mechanical" | "autonomous";

export interface ByosRule {
  description: string;
  entryCondition: string;
  exitCondition: string;
  universe?: string;
  lookbackPeriod?: string;
  profitTarget?: number;
  stopLoss?: number;
}

export interface ByosConfig {
  rules: ByosRule[];
  agentPromptOverride?: string;
  lastScreenedAt?: string;
  screenedSymbols?: string[];
}

export type StopMethod = "INITIAL" | "TRAILING" | "BREAKEVEN";

export type AlertSeverity = "CRITICAL" | "WARNING" | "INFO";

export type AlertCategory =
  | "TRADE"
  | "RISK"
  | "DATA"
  | "SYSTEM"
  | "WATCHLIST";

export type ReconciliationStatus =
  | "CLEAN"
  | "MISMATCH_MINOR"
  | "MISMATCH_CRITICAL"
  | "ERROR";

export type ServiceHealth = "HEALTHY" | "DEGRADED" | "DOWN" | "UNKNOWN";

export type WatchlistItemStatus =
  | "MONITORING"
  | "APPROACHING"
  | "IN_ZONE"
  | "TRIGGERED"
  | "EXPIRED"
  | "REMOVED";

export type ExitReason =
  | "STOP_HIT"
  | "TARGET_HIT"
  | "TIME_STOP"
  | "THESIS_BROKEN"
  | "EARNINGS_EXIT"
  | "REGIME_EXIT"
  | "DISCRETIONARY"
  | "EMERGENCY";

// --- Core Entities ---

export interface Account {
  equity: number;
  buyingPower: number;
  cash: number;
  unsettledCash: number;
  portfolioValue: number;
  mode: TradingMode;
  broker: Broker;
  accountId: string; // last 4 digits only for display
  lastReconciled: string; // ISO timestamp
}

export interface Position {
  id: number;
  symbol: string;
  companyName: string;
  quantity: number;
  avgEntryPrice: number;
  currentPrice: number;
  entryDate: string;
  setupType: SetupType;
  regimeAtEntry: MarketRegime;
  initialRisk: number;
  currentStop: number;
  stopMethod: StopMethod;
  targetPrice: number;
  status: PositionStatus;
  managedBy: ManagedBy;
  broker: Broker;
  // Computed display fields
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  rMultiple: number;
  daysHeld: number;
  timeStopDays: number; // days until time stop
  entryOrderId?: string;
  stopOrderId?: string;
  targetOrderId?: string;
  proposalId?: string;
}

export interface Order {
  id: number;
  clientOrderId: string;
  brokerOrderId?: string;
  proposalId?: string;
  approvalId?: string;
  symbol: string;
  side: OrderSide;
  orderType: OrderType;
  quantity: number;
  filledQty: number;
  limitPrice?: number;
  stopPrice?: number;
  avgFillPrice?: number;
  timeInForce: TimeInForce;
  broker: Broker;
  mode: TradingMode;
  parentOrderId?: number;
  bracketRole?: BracketRole;
  status: OrderStatus;
  createdAt: string;
  filledAt?: string;
  updatedAt: string;
  managedBy: ManagedBy;
}

export interface Proposal {
  proposalId: string;
  symbol: string;
  companyName: string;
  side: OrderSide;
  setupType: SetupType;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  quantity: number;
  riskAmount: number;
  riskPct: number;
  rewardToRisk: number;
  regime: MarketRegime;
  sepaScore: string; // e.g. "8/8"
  rsRating: number;
  status: ProposalStatus;
  createdAt: string;
  expiresAt: string;
  approvalHash?: string;
  rationale: string;
  catalyst?: string;
  heatBefore: number;
  heatAfter: number;
  maxHeat: number;
  positionCountBefore: number;
  positionCountAfter: number;
  maxPositions: number;
  sectorExposure?: string;
  riskGateDecision: "ALLOW" | "BLOCK";
  riskGateId?: string;
  // Multi-perspective analysis (TradingAgents-inspired)
  bullCase?: string;
  bearCase?: string;
  debateSummary?: string;
  riskAssessment?: Record<string, unknown>;
  analystReports?: Record<string, unknown>;
  confidence?: string;
  timeHorizon?: string;
  // 5-tier conviction rating (separate from binary risk gate)
  convictionRating?: ConvictionRating;
  instrumentIdentity?: InstrumentIdentity;
  portfolioContext?: PortfolioContextSnapshot;
  pastLessonsUsed?: PastLesson[];
  analysisMetadata?: AnalysisMetadata;
}

export interface Approval {
  approvalId: string;
  proposalId: string;
  approvalHash: string;
  approvedBy: string;
  approvedAt: string;
  expiresAt: string;
  consumedAt?: string;
  status: ApprovalStatus;
}

export interface JournalEntry {
  id: number;
  positionId?: number;
  symbol: string;
  setupType: SetupType;
  entryDate: string;
  exitDate?: string;
  entryPrice: number;
  exitPrice?: number;
  rMultiple?: number;
  entryRationale?: string;
  exitAnalysis?: string;
  lessons?: string;
  ruleAdherence?: Record<string, boolean>;
  tags: string[];
  wouldTakeAgain?: "YES" | "NO" | "MAYBE";
  createdAt: string;
}

export type WatchlistSource = "AGENT_SCAN" | "MANUAL";

export interface WatchlistItem {
  id: number;
  symbol: string;
  companyName: string;
  currentPrice: number;
  setupType?: SetupType;
  buyPoint?: number;
  alertPrice?: number;
  distancePct: number;
  notes?: string;
  addedAt: string;
  expiresAt?: string;
  status: WatchlistItemStatus;
  source: WatchlistSource;
  discoverCandidateId?: number;
}

export interface Alert {
  id: number;
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  message: string;
  symbol?: string;
  actionLabel?: string;
  actionHref?: string;
  acknowledged: boolean;
  createdAt: string;
}

// --- Market Data ---

export interface Quote {
  symbol: string;
  bid: number;
  ask: number;
  last: number;
  change: number;
  changePct: number;
  volume: number;
  timestamp: string;
}

export interface RegimeData {
  current: MarketRegime;
  spyChange: number;
  qqqChange: number;
  iwmChange: number;
  vix: number;
  vixTrend: number[];
  breadthAbove200: number;
  breadthAbove50: number;
  sectorParticipation: number;
  totalSectors: number;
  lastUpdated: string;
}

export interface ScanCandidate {
  rank: number;
  symbol: string;
  companyName: string;
  score: number;
  setupType: SetupType;
  multiScan: boolean;
  currentPrice: number;
  distanceToBuyPoint: number;
  rewardToRisk: number;
  volumeSignal: "ACCUMULATION" | "DISTRIBUTION" | "NEUTRAL";
  sector: string;
  earningsDays?: number;
  rsRating: number;
}

export interface OHLCVBar {
  time: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// --- System Health ---

export interface ServiceStatus {
  name: string;
  status: ServiceHealth;
  lastCheck: string;
  responseTimeMs?: number;
  message?: string;
}

export interface DataFreshness {
  source: string;
  dataType: string;
  lastUpdated: string;
  maxAgeSeconds: number;
  currentAgeSeconds: number;
  isFresh: boolean;
}

export interface CronJobStatus {
  name: string;
  schedule: string;
  lastRun?: string;
  nextRun: string;
  lastResult: "SUCCESS" | "FAILURE" | "RUNNING" | "NEVER_RUN";
  message?: string;
}

export interface ReconciliationResult {
  id: number;
  runType: "STARTUP" | "PERIODIC" | "EOD" | "MANUAL";
  broker: Broker;
  positionsMatch: boolean;
  ordersMatch: boolean;
  cashMatch: boolean;
  status: ReconciliationStatus;
  discrepancies?: string[];
  runAt: string;
}

// --- Briefings ---

export interface BriefingSection {
  title: string;
  content: string;
  status?: "OK" | "WARNING" | "CRITICAL";
}

export interface Briefing {
  id: string;
  type: "MORNING" | "EOD" | "WEEKLY" | "MONTHLY" | "QUARTERLY";
  date: string;
  generatedAt: string;
  sections: BriefingSection[];
  actionItems: string[];
}

// --- Circuit Breakers ---

export interface CircuitBreaker {
  name: string;
  label: string;
  currentValue: number;
  threshold: number;
  unit: string;
  status: "OK" | "WARNING" | "TRIGGERED";
}

// --- Performance ---

export interface PerformanceStats {
  totalTrades: number;
  winners: number;
  losers: number;
  winRate: number;
  totalR: number;
  avgR: number;
  medianR: number;
  profitFactor: number;
  expectancy: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdown: number;
  maxDrawdownDuration: number;
  grossProfit: number;
  grossLoss: number;
  netProfit: number;
}

// --- Trade Reflections ---

export interface TradeReflection {
  id: number;
  positionId?: number;
  proposalId?: string;
  symbol: string;
  tradeDate: string;
  setupType?: string;
  entryPrice?: number;
  exitPrice?: number;
  holdingDays?: number;
  rawReturn?: number;
  alphaReturn?: number;
  rMultiple?: number;
  reflection?: string;
  originalThesis?: string;
  thesisOutcome?: ThesisOutcome;
  lesson?: string;
  benchmarkSymbol: string;
  benchmarkReturn?: number;
  entryDate?: string;
  exitDate?: string;
  exitReason?: string;
  convictionAtEntry?: ConvictionRating;
  status: "PENDING" | "SETTLED" | "FAILED";
  settledAt?: string;
  createdAt: string;
}

export interface EquityCurvePoint {
  date: string;
  equity: number;
  benchmark: number;
  drawdown: number;
}

export interface TradeResult {
  symbol: string;
  setupType: SetupType;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  rMultiple: number;
  exitReason: ExitReason;
  holdingDays: number;
  regime: MarketRegime;
}
