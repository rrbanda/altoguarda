import { describe, expect, it } from "vitest";
import {
  assessPlanFreshness,
  computeSmaSeries,
  distanceToPivotPct,
  needsAutoDraftPlan,
  resolveDisplayPrice,
  shouldRefreshAutoDraft,
  suggestPlanFromLive,
} from "@/lib/chart/sync";
import { buildDeterministicTradePlan } from "@/lib/services/candidate-trade-plan";

describe("computeSmaSeries", () => {
  it("returns empty until period bars exist", () => {
    const candles = [
      { time: "2026-01-01", close: 10 },
      { time: "2026-01-02", close: 12 },
    ];
    expect(computeSmaSeries(candles, 3)).toEqual([]);
  });

  it("computes exact SMA and last value", () => {
    const candles = [
      { time: "2026-01-01", close: 10 },
      { time: "2026-01-02", close: 12 },
      { time: "2026-01-03", close: 14 },
      { time: "2026-01-04", close: 16 },
    ];
    const sma = computeSmaSeries(candles, 3);
    expect(sma).toHaveLength(2);
    expect(sma[0]).toEqual({ time: "2026-01-03", value: 12 });
    expect(sma[1]).toEqual({ time: "2026-01-04", value: 14 });
  });
});

describe("resolveDisplayPrice", () => {
  it("prefers live quote, then last close, then scan", () => {
    expect(
      resolveDisplayPrice({ quoteLast: 144, lastClose: 140, scanPrice: 130 })
    ).toEqual({ price: 144, source: "live" });
    expect(
      resolveDisplayPrice({ quoteLast: null, lastClose: 140, scanPrice: 130 })
    ).toEqual({ price: 140, source: "last_close" });
    expect(
      resolveDisplayPrice({ quoteLast: null, lastClose: null, scanPrice: 130 })
    ).toEqual({ price: 130, source: "scan" });
  });
});

describe("assessPlanFreshness", () => {
  it("flags through-pivot when entry still at breakout", () => {
    const r = assessPlanFreshness({
      price: 144.16,
      entry: 131.38,
      stop: 122.18,
      pivot: 131.38,
    });
    expect(r.status).toBe("through_pivot");
  });

  it("flags below stop", () => {
    const r = assessPlanFreshness({
      price: 100,
      entry: 131,
      stop: 122,
      pivot: 131,
    });
    expect(r.status).toBe("below_stop");
  });

  it("ok when still below pivot entry", () => {
    const r = assessPlanFreshness({
      price: 120,
      entry: 131,
      stop: 110,
      pivot: 131,
    });
    expect(r.status).toBe("ok");
  });
});

describe("needsAutoDraftPlan / shouldRefreshAutoDraft", () => {
  it("needs draft when any leg missing", () => {
    expect(
      needsAutoDraftPlan({
        planEntry: null,
        planStop: null,
        planTarget: null,
      })
    ).toBe(true);
    expect(
      needsAutoDraftPlan({
        planEntry: "$1",
        planStop: "$0.9",
        planTarget: "$1.2",
      })
    ).toBe(false);
  });

  it("drafts once then upgrades when price source improves", () => {
    expect(
      shouldRefreshAutoDraft({
        needsDraft: true,
        price: 10,
        priceSource: "scan",
        candidateId: "1",
        lastDraft: null,
        userEdited: false,
      })
    ).toBe(true);

    expect(
      shouldRefreshAutoDraft({
        needsDraft: true,
        price: 10,
        priceSource: "scan",
        candidateId: "1",
        lastDraft: { candidateId: "1", source: "scan" },
        userEdited: false,
      })
    ).toBe(false);

    expect(
      shouldRefreshAutoDraft({
        needsDraft: true,
        price: 10.5,
        priceSource: "live",
        candidateId: "1",
        lastDraft: { candidateId: "1", source: "scan" },
        userEdited: false,
      })
    ).toBe(true);

    expect(
      shouldRefreshAutoDraft({
        needsDraft: true,
        price: 10.5,
        priceSource: "live",
        candidateId: "1",
        lastDraft: { candidateId: "1", source: "scan" },
        userEdited: true,
      })
    ).toBe(false);
  });
});

describe("suggestPlanFromLive / buildDeterministicTradePlan", () => {
  it("does not leave entry stuck on cleared pivot", () => {
    const plan = suggestPlanFromLive({ currentPrice: 144.16, pivotPrice: 131.38 });
    const entry = parseFloat(plan.entry.replace(/[^0-9.]/g, ""));
    expect(entry).toBeGreaterThan(140);
    expect(plan.rewardRisk).toBeGreaterThanOrEqual(2);
  });

  it("uses pivot as entry when still below", () => {
    const plan = buildDeterministicTradePlan({
      currentPrice: 100,
      pivotPrice: 105,
    });
    const nums = [...plan.entry.matchAll(/(\d+\.\d+)/g)].map((m) =>
      parseFloat(m[1])
    );
    expect(nums.length).toBeGreaterThanOrEqual(1);
    const mid = nums.length >= 2 ? (nums[0] + nums[1]) / 2 : nums[0];
    expect(mid).toBeCloseTo(105, 0);
    expect(plan.rewardRisk).toBeGreaterThanOrEqual(2);
  });

  it("matches distance helper sign", () => {
    expect(distanceToPivotPct(144, 131)).toBeGreaterThan(0);
    expect(distanceToPivotPct(120, 131)).toBeLessThan(0);
  });
});
