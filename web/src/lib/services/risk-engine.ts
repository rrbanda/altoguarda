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

export type RiskGateDecision = "ALLOW" | "BLOCK";

export interface RiskGateResult {
  decision: RiskGateDecision;
  reasons: string[];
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
      return config.maxHeatCautious;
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
  proposalRisk: number; // dollar risk of the proposed trade
  equity: number;
  currentHeat: number;
  regime: string;
  positionCount: number;
  concentration: Map<string, number>;
  proposedSymbol: string;
  config?: RiskConfig;
}): RiskGateResult {
  const config = params.config ?? DEFAULT_RISK_CONFIG;
  const reasons: string[] = [];

  // Heat after adding this trade
  const heatAfter =
    params.currentHeat +
    (params.equity > 0 ? params.proposalRisk / params.equity : 1);

  const heatLimit = getHeatLimit(params.regime, config);

  // Check heat
  if (heatAfter > heatLimit) {
    reasons.push(
      `Heat would exceed limit: ${(heatAfter * 100).toFixed(1)}% > ${(heatLimit * 100).toFixed(1)}%`
    );
  }

  // Check position count
  if (params.positionCount >= config.maxPositions) {
    reasons.push(
      `Max positions reached: ${params.positionCount}/${config.maxPositions}`
    );
  }

  // Check concentration
  const existingConc = params.concentration.get(params.proposedSymbol) ?? 0;
  if (existingConc > 0) {
    reasons.push(
      `Already have exposure to ${params.proposedSymbol}: ${(existingConc * 100).toFixed(1)}%`
    );
  }

  return {
    decision: reasons.length > 0 ? "BLOCK" : "ALLOW",
    reasons,
    heat: params.currentHeat,
    heatAfter,
  };
}
