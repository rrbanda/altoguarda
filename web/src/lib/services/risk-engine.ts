/**
 * Risk Engine — pure computation functions
 *
 * Computes: portfolio heat, daily P&L, drawdown, concentration,
 * circuit breakers, and risk gate decisions.
 *
 * See: docs/01-trading/risk-policy.md
 */

import type { BrokerPosition, BrokerBalances } from "@/lib/broker/types";

// ── Types ──

export interface RiskSummary {
  heat: number; // total risk as % of equity
  heatLimit: number;
  dailyPnl: number;
  dailyPnlPct: number;
  dailyLossLimit: number;
  drawdownFromPeak: number;
  drawdownPct: number;
  maxDrawdownPct: number;
  positionCount: number;
  maxPositions: number;
  largestPosition: { symbol: string; pct: number } | null;
  maxConcentration: number;
}

export interface CircuitBreaker {
  name: string;
  status: "OK" | "WARNING" | "TRIGGERED";
  current: number;
  limit: number;
  message: string;
}

export type RiskGateDecision = "ALLOW" | "BLOCK" | "REQUIRES_REVIEW";

export interface RiskCheckResult {
  name: string;
  passed: boolean;
  value?: number | string;
  limit?: number | string;
  reason?: string;
}

export interface RiskGateResult {
  decision: RiskGateDecision;
  reasons: string[];
  checks: RiskCheckResult[];
  heat: number;
  heatAfter: number;
}

// ── Config defaults (from CONFIG.md, overridden by config_snapshots) ──

export interface RiskConfig {
  // Portfolio heat (CONFIG.md: HEAT_MAX_*)
  maxHeatNormal: number; // HEAT_MAX_RISK_ON = 3%
  maxHeatCautious: number; // HEAT_MAX_RISK_CAUTIOUS = 1%
  maxHeatAggressive: number; // HEAT_MAX_RISK_MODERATE = 2%

  // Circuit breakers
  dailyLossLimitPct: number; // CONFIG.md: 2% daily loss → block new entries
  maxDrawdownPct: number; // CONFIG.md: 10% → managed closure

  // Position limits
  maxPositions: number; // CONFIG.md: MAX_POSITIONS_RISK_ON = 6
  maxSinglePositionPct: number; // CONFIG.md: POSITION_MAX_PCT_ABSOLUTE = 20%
  maxSectorExposurePct: number; // CONFIG.md: MAX_POSITIONS_SAME_SECTOR = 2 (mapped to %)

  // Per-trade risk (CONFIG.md: RISK_PCT_*)
  riskPctRiskOn: number; // 0.75%
  riskPctCautious: number; // 0.25%
  riskPctMax: number; // 1.0% hard cap

  // Drawdown thresholds
  drawdownPausePct: number; // 6% — pause new entries
  drawdownHardStopPct: number; // 10% — managed closure

  // Per-trade gating
  minRewardToRisk: number; // CONFIG.md: 2:1 minimum R:R
  maxTradeRiskPct: number; // CONFIG.md: 1% hard cap per trade
  requireMarketOpen: boolean; // Block submissions outside market hours
  maxSectorPositions: number; // CONFIG.md: max 2 positions per sector

  // Approval
  approvalExpiryMinutes: number; // 30 min during market hours
  entryDriftMaxPct: number; // 2% — price drift invalidates approval
}

function envFloat(key: string, fallback: number): number {
  const v = process.env[key];
  if (!v) return fallback;
  const n = parseFloat(v);
  return isNaN(n) ? fallback : n;
}

function envInt(key: string, fallback: number): number {
  const v = process.env[key];
  if (!v) return fallback;
  const n = parseInt(v, 10);
  return isNaN(n) ? fallback : n;
}

export const DEFAULT_RISK_CONFIG: RiskConfig = {
  maxHeatNormal: envFloat("RISK_HEAT_MAX_NORMAL", 0.03),
  maxHeatCautious: envFloat("RISK_HEAT_MAX_CAUTIOUS", 0.01),
  maxHeatAggressive: envFloat("RISK_HEAT_MAX_AGGRESSIVE", 0.02),
  dailyLossLimitPct: envFloat("RISK_DAILY_LOSS_LIMIT_PCT", 0.02),
  maxDrawdownPct: envFloat("RISK_MAX_DRAWDOWN_PCT", 0.10),
  maxPositions: envInt("RISK_MAX_POSITIONS", 6),
  maxSinglePositionPct: envFloat("RISK_MAX_SINGLE_POSITION_PCT", 0.20),
  maxSectorExposurePct: envFloat("RISK_MAX_SECTOR_EXPOSURE_PCT", 0.40),
  riskPctRiskOn: envFloat("RISK_PCT_RISK_ON", 0.0075),
  riskPctCautious: envFloat("RISK_PCT_CAUTIOUS", 0.0025),
  riskPctMax: envFloat("RISK_PCT_MAX", 0.01),
  drawdownPausePct: envFloat("RISK_DRAWDOWN_PAUSE_PCT", 0.06),
  drawdownHardStopPct: envFloat("RISK_DRAWDOWN_HARD_STOP_PCT", 0.10),
  minRewardToRisk: envFloat("RISK_MIN_REWARD_TO_RISK", 2.0),
  maxTradeRiskPct: envFloat("RISK_MAX_TRADE_RISK_PCT", 0.01),
  requireMarketOpen: process.env.RISK_REQUIRE_MARKET_OPEN !== "false",
  maxSectorPositions: envInt("RISK_MAX_SECTOR_POSITIONS", 2),
  approvalExpiryMinutes: envInt("APPROVAL_EXPIRY_MINUTES", 30),
  entryDriftMaxPct: envFloat("APPROVAL_ENTRY_DRIFT_MAX_PCT", 0.02),
};

// ── Pure computation ──

/** Compute portfolio heat: sum of (position risk / equity) */
export function computeHeat(
  localPositions: Array<{
    quantity: number;
    avgEntryPrice: number;
    currentStop: number;
  }>,
  equity: number
): number {
  if (equity <= 0) return 1; // max risk if equity unknown

  let totalRisk = 0;
  for (const pos of localPositions) {
    const riskPerShare = Math.abs(pos.avgEntryPrice - pos.currentStop);
    totalRisk += riskPerShare * pos.quantity;
  }

  return totalRisk / equity;
}

/** Compute daily P&L from broker positions */
export function computeDailyPnl(positions: BrokerPosition[]): {
  totalPnl: number;
  totalPnlPct: number;
} {
  const totalPnl = positions.reduce((sum, p) => sum + p.unrealizedPnl, 0);
  const totalValue = positions.reduce((sum, p) => sum + p.marketValue, 0);
  const totalPnlPct = totalValue > 0 ? (totalPnl / totalValue) * 100 : 0;

  return { totalPnl, totalPnlPct };
}

/** Compute drawdown from equity high water mark */
export function computeDrawdown(
  currentEquity: number,
  peakEquity: number
): { amount: number; pct: number } {
  if (peakEquity <= 0) return { amount: 0, pct: 0 };
  const amount = Math.max(0, peakEquity - currentEquity);
  const pct = amount / peakEquity;
  return { amount, pct };
}

/** Compute position concentration */
export function computeConcentration(
  positions: BrokerPosition[],
  equity: number
): Map<string, number> {
  const concentration = new Map<string, number>();
  if (equity <= 0) return concentration;

  for (const pos of positions) {
    concentration.set(pos.symbol, Math.abs(pos.marketValue) / equity);
  }

  return concentration;
}

/** Get the appropriate heat limit for the current regime */
export function getHeatLimit(
  regime: string,
  config: RiskConfig = DEFAULT_RISK_CONFIG
): number {
  switch (regime) {
    case "CAUTIOUS":
    case "OFF":
    case "DEFENSIVE":
      return config.maxHeatCautious;
    case "RISK_ON":
    case "AGGRESSIVE":
      return config.maxHeatAggressive;
    default:
      return config.maxHeatNormal;
  }
}

/** Evaluate all circuit breakers */
export function evaluateCircuitBreakers(params: {
  dailyPnl: number;
  equity: number;
  peakEquity: number;
  heat: number;
  regime: string;
  positionCount: number;
  config?: RiskConfig;
}): CircuitBreaker[] {
  const config = params.config ?? DEFAULT_RISK_CONFIG;
  const breakers: CircuitBreaker[] = [];

  // 1. Daily P&L limit
  const dailyLoss = params.equity > 0 ? -params.dailyPnl / params.equity : 0;
  const dailyLimit = config.dailyLossLimitPct;
  breakers.push({
    name: "Daily Loss",
    status:
      dailyLoss >= dailyLimit
        ? "TRIGGERED"
        : dailyLoss >= dailyLimit * 0.75
          ? "WARNING"
          : "OK",
    current: Math.round(dailyLoss * 10000) / 100,
    limit: Math.round(dailyLimit * 10000) / 100,
    message:
      dailyLoss >= dailyLimit
        ? `Daily loss limit breached: -${(dailyLoss * 100).toFixed(1)}%`
        : `Daily loss: -${(dailyLoss * 100).toFixed(1)}%`,
  });

  // 2. Drawdown limit
  const drawdown = computeDrawdown(params.equity, params.peakEquity);
  breakers.push({
    name: "Drawdown",
    status:
      drawdown.pct >= config.maxDrawdownPct
        ? "TRIGGERED"
        : drawdown.pct >= config.maxDrawdownPct * 0.75
          ? "WARNING"
          : "OK",
    current: Math.round(drawdown.pct * 10000) / 100,
    limit: Math.round(config.maxDrawdownPct * 10000) / 100,
    message:
      drawdown.pct >= config.maxDrawdownPct
        ? `Drawdown limit breached: -${(drawdown.pct * 100).toFixed(1)}%`
        : `Drawdown: -${(drawdown.pct * 100).toFixed(1)}%`,
  });

  // 3. Portfolio heat
  const heatLimit = getHeatLimit(params.regime, config);
  breakers.push({
    name: "Portfolio Heat",
    status:
      params.heat >= heatLimit
        ? "TRIGGERED"
        : params.heat >= heatLimit * 0.75
          ? "WARNING"
          : "OK",
    current: Math.round(params.heat * 10000) / 100,
    limit: Math.round(heatLimit * 10000) / 100,
    message:
      params.heat >= heatLimit
        ? `Heat limit breached: ${(params.heat * 100).toFixed(1)}%`
        : `Heat: ${(params.heat * 100).toFixed(1)}%`,
  });

  // 4. Position count
  breakers.push({
    name: "Position Count",
    status:
      params.positionCount >= config.maxPositions
        ? "TRIGGERED"
        : params.positionCount >= config.maxPositions - 1
          ? "WARNING"
          : "OK",
    current: params.positionCount,
    limit: config.maxPositions,
    message:
      params.positionCount >= config.maxPositions
        ? `Max positions reached: ${params.positionCount}/${config.maxPositions}`
        : `Positions: ${params.positionCount}/${config.maxPositions}`,
  });

  return breakers;
}

/** Risk gate: evaluate whether a new proposal should be allowed */
export function evaluateRiskGate(params: {
  proposalRisk: number;
  equity: number;
  currentHeat: number;
  regime: string;
  positionCount: number;
  concentration: Map<string, number>;
  proposedSymbol: string;
  config?: RiskConfig;
  // Optional extended checks — skip when not provided
  rewardToRisk?: number;
  tradeRiskPct?: number;
  marketOpen?: boolean;
  dailyPnl?: number;
  drawdownPct?: number;
  sectorExposure?: Map<string, number>;
  proposedSector?: string;
  tradingGateOpen?: boolean;
  tradingMode?: string;
  // Phase 3 additions
  buyingPower?: number;
  positionCost?: number;
  approvedAt?: Date;
  currentPrice?: number;
  approvedEntry?: number;
}): RiskGateResult {
  const config = params.config ?? DEFAULT_RISK_CONFIG;
  const reasons: string[] = [];
  const checks: RiskCheckResult[] = [];

  const heatAfter =
    params.currentHeat +
    (params.equity > 0 ? params.proposalRisk / params.equity : 1);
  const heatLimit = getHeatLimit(params.regime, config);

  // 1. Stop presence
  const stopPresent = params.proposalRisk > 0;
  checks.push({
    name: "Stop presence",
    passed: stopPresent,
    value: stopPresent ? "Present" : "Missing",
    limit: "Required",
    ...(!stopPresent && { reason: "Proposal has no valid stop-loss (risk ≤ 0)" }),
  });
  if (!stopPresent) reasons.push("Proposal has no valid stop-loss (risk ≤ 0)");

  // 2. Heat
  const heatPassed = heatAfter <= heatLimit;
  checks.push({
    name: "Portfolio heat",
    passed: heatPassed,
    value: +(heatAfter * 100).toFixed(1),
    limit: +(heatLimit * 100).toFixed(1),
    ...(!heatPassed && {
      reason: `Heat would exceed limit: ${(heatAfter * 100).toFixed(1)}% > ${(heatLimit * 100).toFixed(1)}%`,
    }),
  });
  if (!heatPassed) {
    reasons.push(
      `Heat would exceed limit: ${(heatAfter * 100).toFixed(1)}% > ${(heatLimit * 100).toFixed(1)}%`
    );
  }

  // 3. Position count
  const posPassed = params.positionCount < config.maxPositions;
  checks.push({
    name: "Position count",
    passed: posPassed,
    value: params.positionCount,
    limit: config.maxPositions,
    ...(!posPassed && {
      reason: `Max positions reached: ${params.positionCount}/${config.maxPositions}`,
    }),
  });
  if (!posPassed) {
    reasons.push(
      `Max positions reached: ${params.positionCount}/${config.maxPositions}`
    );
  }

  // 4. Duplicate symbol exposure
  const existingConc = params.concentration.get(params.proposedSymbol) ?? 0;
  const concPassed = existingConc === 0;
  checks.push({
    name: "Duplicate exposure",
    passed: concPassed,
    value: +(existingConc * 100).toFixed(1),
    limit: 0,
    ...(!concPassed && {
      reason: `Already have exposure to ${params.proposedSymbol}: ${(existingConc * 100).toFixed(1)}%`,
    }),
  });
  if (!concPassed) {
    reasons.push(
      `Already have exposure to ${params.proposedSymbol}: ${(existingConc * 100).toFixed(1)}%`
    );
  }

  // 5. R:R ratio (optional)
  if (params.rewardToRisk !== undefined) {
    const rrPassed = params.rewardToRisk >= config.minRewardToRisk;
    checks.push({
      name: "Reward-to-risk",
      passed: rrPassed,
      value: +params.rewardToRisk.toFixed(2),
      limit: config.minRewardToRisk,
      ...(!rrPassed && {
        reason: `R:R ${params.rewardToRisk.toFixed(2)} below minimum ${config.minRewardToRisk}`,
      }),
    });
    if (!rrPassed) {
      reasons.push(
        `R:R ${params.rewardToRisk.toFixed(2)} below minimum ${config.minRewardToRisk}`
      );
    }
  }

  // 6. Per-trade risk cap (optional)
  if (params.tradeRiskPct !== undefined) {
    const trPassed = params.tradeRiskPct <= config.maxTradeRiskPct;
    checks.push({
      name: "Per-trade risk cap",
      passed: trPassed,
      value: +(params.tradeRiskPct * 100).toFixed(2),
      limit: +(config.maxTradeRiskPct * 100).toFixed(2),
      ...(!trPassed && {
        reason: `Trade risk ${(params.tradeRiskPct * 100).toFixed(2)}% exceeds cap ${(config.maxTradeRiskPct * 100).toFixed(2)}%`,
      }),
    });
    if (!trPassed) {
      reasons.push(
        `Trade risk ${(params.tradeRiskPct * 100).toFixed(2)}% exceeds cap ${(config.maxTradeRiskPct * 100).toFixed(2)}%`
      );
    }
  }

  // 7. Market hours (optional)
  if (params.marketOpen !== undefined && config.requireMarketOpen) {
    checks.push({
      name: "Market hours",
      passed: params.marketOpen,
      value: params.marketOpen ? "Open" : "Closed",
      limit: "Open",
      ...(!params.marketOpen && { reason: "Market is closed" }),
    });
    if (!params.marketOpen) reasons.push("Market is closed");
  }

  // 8. Daily loss circuit breaker (optional)
  if (params.dailyPnl !== undefined && params.equity > 0) {
    const dailyLossPct = Math.max(0, -params.dailyPnl / params.equity);
    const dlPassed = dailyLossPct < config.dailyLossLimitPct;
    checks.push({
      name: "Daily loss breaker",
      passed: dlPassed,
      value: +(dailyLossPct * 100).toFixed(2),
      limit: +(config.dailyLossLimitPct * 100).toFixed(2),
      ...(!dlPassed && {
        reason: `Daily loss ${(dailyLossPct * 100).toFixed(1)}% exceeds limit ${(config.dailyLossLimitPct * 100).toFixed(1)}%`,
      }),
    });
    if (!dlPassed) {
      reasons.push(
        `Daily loss ${(dailyLossPct * 100).toFixed(1)}% exceeds limit ${(config.dailyLossLimitPct * 100).toFixed(1)}%`
      );
    }
  }

  // 9. Drawdown circuit breaker (optional)
  if (params.drawdownPct !== undefined) {
    const ddPassed = params.drawdownPct < config.maxDrawdownPct;
    checks.push({
      name: "Drawdown breaker",
      passed: ddPassed,
      value: +(params.drawdownPct * 100).toFixed(2),
      limit: +(config.maxDrawdownPct * 100).toFixed(2),
      ...(!ddPassed && {
        reason: `Drawdown ${(params.drawdownPct * 100).toFixed(1)}% exceeds limit ${(config.maxDrawdownPct * 100).toFixed(1)}%`,
      }),
    });
    if (!ddPassed) {
      reasons.push(
        `Drawdown ${(params.drawdownPct * 100).toFixed(1)}% exceeds limit ${(config.maxDrawdownPct * 100).toFixed(1)}%`
      );
    }
  }

  // 10. Sector exposure (optional)
  if (
    params.sectorExposure !== undefined &&
    params.proposedSector !== undefined &&
    params.proposedSector !== ""
  ) {
    const sectorCount = params.sectorExposure.get(params.proposedSector) ?? 0;
    const secPassed = sectorCount < config.maxSectorPositions;
    checks.push({
      name: "Sector exposure",
      passed: secPassed,
      value: sectorCount,
      limit: config.maxSectorPositions,
      ...(!secPassed && {
        reason: `Sector ${params.proposedSector} already has ${sectorCount}/${config.maxSectorPositions} positions`,
      }),
    });
    if (!secPassed) {
      reasons.push(
        `Sector ${params.proposedSector} already has ${sectorCount}/${config.maxSectorPositions} positions`
      );
    }
  }

  // 11. Trading gate (optional)
  if (params.tradingGateOpen !== undefined) {
    checks.push({
      name: "Trading gate",
      passed: params.tradingGateOpen,
      value: params.tradingGateOpen ? "Open" : "Closed",
      limit: "Open",
      ...(!params.tradingGateOpen && { reason: "Trading gate is closed" }),
    });
    if (!params.tradingGateOpen) reasons.push("Trading gate is closed");
  }

  // 12. Mode check (optional)
  if (params.tradingMode !== undefined) {
    const modePassed = params.tradingMode === "PAPER" || params.tradingMode === "LIVE";
    checks.push({
      name: "Trading mode",
      passed: modePassed,
      value: params.tradingMode || "(empty)",
      limit: "PAPER | LIVE",
      ...(!modePassed && { reason: `Invalid trading mode: ${params.tradingMode || "(empty)"}` }),
    });
    if (!modePassed) reasons.push(`Invalid trading mode: ${params.tradingMode || "(empty)"}`);
  }

  // 13. Buying power (optional)
  if (params.buyingPower !== undefined && params.positionCost !== undefined) {
    const bpPassed = params.buyingPower >= params.positionCost;
    checks.push({
      name: "Buying power",
      passed: bpPassed,
      value: Math.round(params.buyingPower),
      limit: Math.round(params.positionCost),
      ...(!bpPassed && {
        reason: `Insufficient buying power: $${Math.round(params.buyingPower)} < $${Math.round(params.positionCost)} needed`,
      }),
    });
    if (!bpPassed) {
      reasons.push(
        `Insufficient buying power: $${Math.round(params.buyingPower)} < $${Math.round(params.positionCost)} needed`
      );
    }
  }

  // 14. Approval expiry (optional)
  if (params.approvedAt !== undefined) {
    const now = new Date();
    const elapsed = (now.getTime() - params.approvedAt.getTime()) / 60_000;
    const expiryPassed = elapsed <= config.approvalExpiryMinutes;
    checks.push({
      name: "Approval expiry",
      passed: expiryPassed,
      value: `${Math.round(elapsed)}min`,
      limit: `${config.approvalExpiryMinutes}min`,
      ...(!expiryPassed && {
        reason: `Approval expired: ${Math.round(elapsed)}min > ${config.approvalExpiryMinutes}min limit`,
      }),
    });
    if (!expiryPassed) {
      reasons.push(`Approval expired: ${Math.round(elapsed)}min > ${config.approvalExpiryMinutes}min limit`);
    }
  }

  // 15. Entry drift (optional)
  if (
    params.currentPrice !== undefined &&
    params.approvedEntry !== undefined &&
    params.approvedEntry > 0
  ) {
    const driftPct = Math.abs(params.currentPrice - params.approvedEntry) / params.approvedEntry;
    const driftPassed = driftPct <= config.entryDriftMaxPct;
    checks.push({
      name: "Entry drift",
      passed: driftPassed,
      value: `${(driftPct * 100).toFixed(2)}%`,
      limit: `${(config.entryDriftMaxPct * 100).toFixed(2)}%`,
      ...(!driftPassed && {
        reason: `Price drifted ${(driftPct * 100).toFixed(2)}% from approved entry (limit ${(config.entryDriftMaxPct * 100).toFixed(2)}%)`,
      }),
    });
    if (!driftPassed) {
      reasons.push(
        `Price drifted ${(driftPct * 100).toFixed(2)}% from approved entry (limit ${(config.entryDriftMaxPct * 100).toFixed(2)}%)`
      );
    }
  }

  // Decision: BLOCK if any check failed, REQUIRES_REVIEW for borderline, ALLOW otherwise
  let decision: RiskGateDecision;
  if (reasons.length > 0) {
    decision = "BLOCK";
  } else {
    const heatRatio = heatLimit > 0 ? heatAfter / heatLimit : 0;
    const positionSlots = config.maxPositions - params.positionCount;
    const borderline =
      (heatRatio >= 0.8 && heatRatio <= 1.0) ||
      positionSlots === 1;
    decision = borderline ? "REQUIRES_REVIEW" : "ALLOW";
  }

  return {
    decision,
    reasons,
    checks,
    heat: params.currentHeat,
    heatAfter,
  };
}

/**
 * Compute position size (shares) from account equity and per-trade risk %.
 *
 * Formula: shares = floor((equity × riskPct) / riskPerShare)
 * Capped by maxTradeRiskPct and maxSinglePositionPct.
 * Falls back to a conservative 1 share if inputs are invalid.
 */
export function computePositionSize(params: {
  equity: number;
  entryPrice: number;
  stopPrice: number;
  regime?: string;
  config?: RiskConfig;
}): { quantity: number; riskAmount: number; riskPct: number } {
  const config = params.config ?? DEFAULT_RISK_CONFIG;
  const riskPerShare = Math.abs(params.entryPrice - params.stopPrice);

  if (riskPerShare <= 0 || params.equity <= 0 || params.entryPrice <= 0) {
    return { quantity: 1, riskAmount: riskPerShare, riskPct: 0 };
  }

  const riskPct =
    params.regime === "CAUTIOUS" || params.regime === "OFF" || params.regime === "DEFENSIVE"
      ? config.riskPctCautious
      : config.riskPctRiskOn;
  const effectiveRiskPct = Math.min(riskPct, config.riskPctMax);
  const riskBudget = params.equity * effectiveRiskPct;

  let quantity = Math.floor(riskBudget / riskPerShare);

  const positionValue = quantity * params.entryPrice;
  const maxPositionValue = params.equity * config.maxSinglePositionPct;
  if (positionValue > maxPositionValue) {
    quantity = Math.floor(maxPositionValue / params.entryPrice);
  }

  quantity = Math.max(1, quantity);

  return {
    quantity,
    riskAmount: quantity * riskPerShare,
    riskPct: effectiveRiskPct,
  };
}

/** Compute the max risk budget for the next trade based on equity, regime, and config */
export function computeNextTradeBudget(params: {
  equity: number;
  regime: string;
  config?: RiskConfig;
}): { budgetDollars: number; riskPct: number } {
  const config = params.config ?? DEFAULT_RISK_CONFIG;
  if (params.equity <= 0) return { budgetDollars: 0, riskPct: 0 };

  const riskPct =
    params.regime === "CAUTIOUS" || params.regime === "OFF" || params.regime === "DEFENSIVE"
      ? config.riskPctCautious
      : config.riskPctRiskOn;
  const effectiveRiskPct = Math.min(riskPct, config.riskPctMax);
  return {
    budgetDollars: Math.round(params.equity * effectiveRiskPct * 100) / 100,
    riskPct: effectiveRiskPct,
  };
}

/** Compute stress scenarios: all-stops-hit and market drop impact */
export function computeStressScenarios(params: {
  positions: Array<{
    symbol: string;
    quantity: number;
    avgEntryPrice: number;
    currentStop: number;
    marketValue: number;
  }>;
  equity: number;
  dropPcts?: number[];
}): {
  allStopsHit: {
    totalLoss: number;
    totalLossPct: number;
    equityAfter: number;
    perPosition: Array<{ symbol: string; loss: number; lossPct: number }>;
  };
  marketDrops: Array<{
    scenarioPct: number;
    estimatedLoss: number;
    estimatedLossPct: number;
    equityAfter: number;
  }>;
} {
  const drops = params.dropPcts ?? [3, 5, 10];

  let allStopsLoss = 0;
  const perPosition: Array<{ symbol: string; loss: number; lossPct: number }> = [];

  for (const p of params.positions) {
    const loss = Math.abs(p.avgEntryPrice - p.currentStop) * p.quantity;
    allStopsLoss += loss;
    perPosition.push({
      symbol: p.symbol,
      loss: Math.round(loss * 100) / 100,
      lossPct: params.equity > 0 ? Math.round((loss / params.equity) * 10000) / 100 : 0,
    });
  }

  const totalMarketValue = params.positions.reduce((sum, p) => sum + p.marketValue, 0);
  const marketDrops = drops.map((pct) => {
    const dropAmount = totalMarketValue * (pct / 100);
    return {
      scenarioPct: pct,
      estimatedLoss: Math.round(dropAmount * 100) / 100,
      estimatedLossPct: params.equity > 0 ? Math.round((dropAmount / params.equity) * 10000) / 100 : 0,
      equityAfter: Math.round((params.equity - dropAmount) * 100) / 100,
    };
  });

  return {
    allStopsHit: {
      totalLoss: Math.round(allStopsLoss * 100) / 100,
      totalLossPct: params.equity > 0 ? Math.round((allStopsLoss / params.equity) * 10000) / 100 : 0,
      equityAfter: Math.round((params.equity - allStopsLoss) * 100) / 100,
      perPosition,
    },
    marketDrops,
  };
}

/** Compute pairwise return correlation from daily returns. Flag pairs > threshold. */
export function computeCorrelation(
  returns: Map<string, number[]>,
  threshold: number = 0.7
): Array<{ symbolA: string; symbolB: string; correlation: number }> {
  const symbols = Array.from(returns.keys());
  const flagged: Array<{ symbolA: string; symbolB: string; correlation: number }> = [];

  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      const a = returns.get(symbols[i])!;
      const b = returns.get(symbols[j])!;
      const minLen = Math.min(a.length, b.length);
      if (minLen < 10) continue;

      const sliceA = a.slice(-minLen);
      const sliceB = b.slice(-minLen);
      const meanA = sliceA.reduce((s, v) => s + v, 0) / minLen;
      const meanB = sliceB.reduce((s, v) => s + v, 0) / minLen;

      let cov = 0, varA = 0, varB = 0;
      for (let k = 0; k < minLen; k++) {
        const dA = sliceA[k] - meanA;
        const dB = sliceB[k] - meanB;
        cov += dA * dB;
        varA += dA * dA;
        varB += dB * dB;
      }

      const denom = Math.sqrt(varA * varB);
      if (denom === 0) continue;
      const corr = cov / denom;

      if (Math.abs(corr) >= threshold) {
        flagged.push({
          symbolA: symbols[i],
          symbolB: symbols[j],
          correlation: Math.round(corr * 1000) / 1000,
        });
      }
    }
  }

  return flagged;
}
