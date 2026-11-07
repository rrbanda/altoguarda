/**
 * One preflight for a human approve and for paper auto-approve.
 * The order price is a live broker quote, not the display cache.
 */

import type { BrokerQuote } from "@/lib/broker/types";
import { getDecisionRegime } from "@/lib/services/decision-regime";
import { getControls } from "@/lib/services/trading-controls";
import { evaluateEntryPreflight } from "@/lib/trading/decision-rules";

export async function assertNewEntryAllowed(options?: {
  quote?: BrokerQuote;
  requireQuote?: boolean;
  autoApprove?: boolean;
}): Promise<{ allowed: boolean; reason: string }> {
  const requireQuote = options?.requireQuote === true;
  try {
    let row = await getControls();
    const regimeStale =
      !row.regime ||
      !row.regimeAsOf ||
      Date.now() - row.regimeAsOf.getTime() > 15 * 60 * 1000;
    if (regimeStale) {
      try {
        await getDecisionRegime();
        row = await getControls();
      } catch {
        return { allowed: false, reason: "Regime snapshot is unavailable" };
      }
    }
    const quoteAt = options?.quote?.timestamp
      ? Date.parse(options.quote.timestamp)
      : null;
    return evaluateEntryPreflight({
      now: Date.now(),
      gateStatus: row.gateStatus,
      gateReason: row.gateReason,
      reconciliationClean: row.lastReconciliationClean,
      reconciliationAt: row.lastReconciliationAt?.getTime() ?? null,
      regime: row.regime,
      regimeAt: row.regimeAsOf?.getTime() ?? null,
      quoteAt: Number.isFinite(quoteAt) ? quoteAt : null,
      requireQuote,
      tradingMode: process.env.TRADING_MODE,
      autoApprove: options?.autoApprove === true,
    });
  } catch {
    return { allowed: false, reason: "Cannot verify entry preflight" };
  }
}
