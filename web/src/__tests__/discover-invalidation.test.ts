import { describe, it, expect } from "vitest";
import {
  evaluateInvalidation,
  reasonSummary,
  RS_CLIFF,
} from "@/lib/services/discover-invalidation";
import { buildDeterministicTradePlan } from "@/lib/services/candidate-trade-plan";

describe("evaluateInvalidation (D1/D4)", () => {
  it("does not invalidate non-existing universe names", () => {
    const d = evaluateInvalidation({
      symbol: "XYZ",
      sepaPassCount: 2,
      price: 10,
      sma50: 20,
      relativeStrength: 10,
      isExistingCandidate: false,
    });
    expect(d.invalidate).toBe(false);
  });

  it("invalidates SEPA < 5, below SMA50, and RS cliff", () => {
    const d = evaluateInvalidation({
      symbol: "ABC",
      sepaPassCount: 3,
      price: 40,
      sma50: 50,
      relativeStrength: RS_CLIFF - 1,
      isExistingCandidate: true,
    });
    expect(d.invalidate).toBe(true);
    expect(d.reasons.length).toBe(3);
    expect(reasonSummary([d])).toContain("ABC");
  });

  it("keeps intact SEPA leaders", () => {
    const d = evaluateInvalidation({
      symbol: "NVDA",
      sepaPassCount: 7,
      price: 200,
      sma50: 180,
      relativeStrength: 70,
      isExistingCandidate: true,
    });
    expect(d.invalidate).toBe(false);
  });
});

describe("buildDeterministicTradePlan (B3 fallback)", () => {
  it("produces entry/stop/target with R:R >= 2", () => {
    const plan = buildDeterministicTradePlan({
      currentPrice: 100,
      pivotPrice: 105,
    });
    expect(plan.entry).toContain("$");
    expect(plan.stop).toContain("$");
    expect(plan.target).toContain("$");
    expect(plan.rewardRisk).toBeGreaterThanOrEqual(2);
  });
});
