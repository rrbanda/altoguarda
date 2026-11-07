/**
 * Regime read model for risk and proposals.
 * The label is the shared broker-tape snapshot. Redis is not used.
 */

import { getDecisionRegime, invalidateDecisionRegime } from "@/lib/services/decision-regime";
import type { DecisionRegime } from "@/lib/trading/decision-rules";

export type Regime = DecisionRegime;

export interface RegimeData {
  regime: Regime;
  spyChange: number;
  vixLevel: number;
  updatedAt: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

export async function getCurrentRegime(): Promise<RegimeData> {
  const decision = await getDecisionRegime();
  return {
    regime: decision.regime,
    spyChange: decision.spyChange,
    vixLevel: decision.vix,
    updatedAt: decision.timestamp,
    confidence: decision.source === "broker" ? "HIGH" : "LOW",
  };
}

export async function invalidateRegimeCache(): Promise<void> {
  await invalidateDecisionRegime();
}
