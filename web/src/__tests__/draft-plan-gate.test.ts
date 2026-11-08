import { describe, it, expect } from "vitest";
import {
  convictionAllowsDraftPlan,
  getDraftPlanConvictionBlock,
} from "@/lib/analysis/draft-plan-gate";

describe("convictionAllowsDraftPlan", () => {
  it("allows BUY and STRONG_BUY after normalization", () => {
    expect(convictionAllowsDraftPlan("BUY")).toBe(true);
    expect(convictionAllowsDraftPlan("strong_buy")).toBe(true);
    expect(convictionAllowsDraftPlan("Overweight")).toBe(true);
  });

  it("blocks HOLD, SELL, STRONG_SELL, REVIEW, and missing", () => {
    for (const rating of ["HOLD", "SELL", "STRONG_SELL", "REVIEW", "", undefined]) {
      expect(convictionAllowsDraftPlan(rating)).toBe(false);
    }
  });
});

describe("getDraftPlanConvictionBlock (OD-AN-05)", () => {
  it("returns PAPER code for non-buyish conviction", () => {
    const r = getDraftPlanConvictionBlock({
      convictionRaw: "HOLD",
      tradingMode: "PAPER",
    });
    expect(r.blocked).toBe(true);
    if (r.blocked) {
      expect(r.code).toBe("CONVICTION_BLOCKED");
      expect(r.message).toContain("HOLD");
    }
  });

  it("returns LIVE_CONVICTION_BLOCKED in LIVE mode", () => {
    const r = getDraftPlanConvictionBlock({
      convictionRaw: "REVIEW",
      tradingMode: "LIVE",
    });
    expect(r.blocked).toBe(true);
    if (r.blocked) {
      expect(r.code).toBe("LIVE_CONVICTION_BLOCKED");
      expect(r.message).toContain("LIVE mode");
    }
  });

  it("does not block BUY in LIVE", () => {
    expect(
      getDraftPlanConvictionBlock({
        convictionRaw: "BUY",
        tradingMode: "LIVE",
      }).blocked
    ).toBe(false);
  });
});
