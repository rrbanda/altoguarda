/**
 * Pure trading-decision rules. Callers persist the result in PostgreSQL.
 * Redis is not an input. A missing gate is closed.
 */

export const RECONCILIATION_MAX_AGE_MS = 5 * 60 * 1000;
export const REGIME_MAX_AGE_MS = 15 * 60 * 1000;
export const QUOTE_MAX_AGE_MS = 60 * 1000;
export const QUOTE_HEALTH_MAX_AGE_MS = 15 * 60 * 1000;

export type GateStatus = "OPEN" | "CLOSED";
export type GateSource = "STARTUP" | "RECONCILIATION" | "KILL_SWITCH";
export type DecisionRegime = "RISK_ON" | "MODERATE" | "CAUTIOUS" | "OFF";

export interface GateTransition {
  status: GateStatus;
  source: GateSource;
  reason: string;
}

export function nextPeak(stored: number | null, current: number): number {
  if (!Number.isFinite(current)) return stored ?? 0;
  if (stored == null || !Number.isFinite(stored)) return current;
  return Math.max(stored, current);
}

export function gateAfterReconciliation(
  currentSource: GateSource | null,
  critical: boolean
): GateTransition {
  if (critical) {
    if (currentSource === "KILL_SWITCH") {
      return {
        status: "CLOSED",
        source: "KILL_SWITCH",
        reason:
          "Kill switch is active. Reconciliation also found a critical mismatch.",
      };
    }
    return {
      status: "CLOSED",
      source: "RECONCILIATION",
      reason: "Critical reconciliation mismatch",
    };
  }
  if (currentSource === "KILL_SWITCH") {
    return {
      status: "CLOSED",
      source: "KILL_SWITCH",
      reason: "Kill switch is active",
    };
  }
  return { status: "OPEN", source: "RECONCILIATION", reason: "" };
}

export function operatorMayOpen(input: {
  reconciliationClean: boolean | null;
  reconciliationAt: number | null;
  now: number;
}): { opened: boolean; reason: string } {
  if (input.reconciliationClean !== true || input.reconciliationAt == null) {
    return {
      opened: false,
      reason: "Reconciliation has not passed. The gate stays closed.",
    };
  }
  if (input.now - input.reconciliationAt > RECONCILIATION_MAX_AGE_MS) {
    return {
      opened: false,
      reason: "Reconciliation is stale. The gate stays closed.",
    };
  }
  return { opened: true, reason: "" };
}

export interface EntryPreflightInput {
  now: number;
  gateStatus: GateStatus | null;
  gateReason?: string | null;
  reconciliationClean: boolean | null;
  reconciliationAt: number | null;
  regime: string | null;
  regimeAt: number | null;
  quoteAt?: number | null;
  requireQuote: boolean;
  tradingMode?: string;
  autoApprove?: boolean;
}

export function evaluateEntryPreflight(input: EntryPreflightInput): {
  allowed: boolean;
  reason: string;
} {
  const mode = (input.tradingMode ?? "PAPER").toUpperCase();
  if (input.autoApprove && mode === "LIVE") {
    return { allowed: false, reason: "Paper auto-approve cannot run in LIVE" };
  }
  if (input.gateStatus !== "OPEN") {
    return {
      allowed: false,
      reason: input.gateReason?.trim() || "Trading gate is closed",
    };
  }
  if (input.reconciliationClean !== true || input.reconciliationAt == null) {
    return { allowed: false, reason: "Reconciliation has not passed" };
  }
  if (input.now - input.reconciliationAt > RECONCILIATION_MAX_AGE_MS) {
    return { allowed: false, reason: "Reconciliation is stale" };
  }
  if (!input.regime || input.regimeAt == null) {
    return { allowed: false, reason: "Regime snapshot is missing" };
  }
  if (input.now - input.regimeAt > REGIME_MAX_AGE_MS) {
    return { allowed: false, reason: "Regime snapshot is stale" };
  }
  if (input.regime === "OFF") {
    return { allowed: false, reason: "Regime is OFF. New entries are blocked." };
  }
  if (input.requireQuote) {
    if (input.quoteAt == null || !Number.isFinite(input.quoteAt)) {
      return { allowed: false, reason: "Live quote is missing" };
    }
    if (input.now - input.quoteAt > QUOTE_MAX_AGE_MS) {
      return { allowed: false, reason: "Live quote is stale" };
    }
  }
  return { allowed: true, reason: "" };
}

export function isUsEquitySessionOpen(now: Date): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  if (weekday === "Sat" || weekday === "Sun") return false;
  const mins = hour * 60 + minute;
  return mins >= 9 * 60 + 30 && mins < 16 * 60;
}

export function isQuoteFeedStale(asOf: number | null, now: Date): boolean {
  if (!isUsEquitySessionOpen(now)) return false;
  if (asOf == null) return true;
  return now.getTime() - asOf > QUOTE_HEALTH_MAX_AGE_MS;
}

export function classifyTape(input: {
  price: number | null;
  sma50: number | null;
  sma200: number | null;
  vix: number;
  spyChange: number;
}): DecisionRegime {
  const { price, sma50, sma200, vix, spyChange } = input;
  if (price == null || sma50 == null || sma200 == null) return "MODERATE";
  if (price < sma200 && vix >= 30) return "OFF";
  if (price < sma50 || vix >= 25) return "CAUTIOUS";
  if (price > sma50 && price > sma200 && vix < 18 && spyChange >= 0) return "RISK_ON";
  return "MODERATE";
}
