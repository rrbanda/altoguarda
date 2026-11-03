/**
 * Unit tests for the deterministic scoring engine.
 *
 * These tests verify that the same inputs always produce the same outputs —
 * the core requirement from strategy-spec.md: "two independent runs produce
 * exactly the same setup decision."
 */

import { describe, it, expect } from "vitest";
import type { Bar } from "@/lib/broker/types";
import {
  checkSepaTemplate,
  checkDisqualifications,
  computeBaseScore,
  tvConsensusPoints,
  fundamentalPoints,
  computeCompositeScore,
  classifyActionQueue,
  classifyVolumeSignal,
  detectPivot,
  detectActionablePivot,
  buildDeterministicExplanation,
  runPreFilter,
  MIN_SWING_PRICE,
  MAX_ABS_PIVOT_DISTANCE_PCT,
} from "@/lib/services/scoring-engine";

/* ── Test data helpers ─────────────────────────────────── */

/** Generate N daily bars with a simple uptrend */
function makeUptrendBars(count: number, startPrice = 100): Bar[] {
  const bars: Bar[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    const dailyReturn = 1 + (Math.sin(i * 0.1) * 0.01 + 0.002); // slight uptrend with wobble
    price *= dailyReturn;
    const high = price * 1.01;
    const low = price * 0.99;
    bars.push({
      t: `2026-${String(Math.floor(i / 30) + 1).padStart(2, "0")}-${String((i % 30) + 1).padStart(2, "0")}T00:00:00Z`,
      o: price * 0.998,
      h: high,
      l: low,
      c: price,
      v: 1_000_000 + Math.floor(Math.random() * 500_000),
    });
  }
  return bars;
}

/** Generate bars in a downtrend */
function makeDowntrendBars(count: number, startPrice = 200): Bar[] {
  const bars: Bar[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    price *= 0.997; // declining
    bars.push({
      t: `2026-${String(Math.floor(i / 30) + 1).padStart(2, "0")}-${String((i % 30) + 1).padStart(2, "0")}T00:00:00Z`,
      o: price * 1.002,
      h: price * 1.01,
      l: price * 0.99,
      c: price,
      v: 800_000,
    });
  }
  return bars;
}

function makeFlatBars(count: number, price = 100): Bar[] {
  return Array.from({ length: count }, (_, i) => ({
    t: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`,
    o: price,
    h: price * 1.005,
    l: price * 0.995,
    c: price,
    v: 1_000_000,
  }));
}

/* ── SEPA Template Tests ───────────────────────────────── */

describe("checkSepaTemplate", () => {
  it("returns empty criteria with insufficient bars", () => {
    const result = checkSepaTemplate(makeFlatBars(50));
    expect(result.passes).toBe(false);
    expect(result.criteria).toHaveLength(0);
    expect(result.passCount).toBe(0);
  });

  it("passes most criteria for a clean uptrend", () => {
    const bars = makeUptrendBars(252, 80); // Strong uptrend from $80
    const result = checkSepaTemplate(bars);
    expect(result.criteria).toHaveLength(8);
    expect(result.passCount).toBeGreaterThanOrEqual(5);
    expect(result.passes).toBe(true);
  });

  it("fails for a downtrend stock", () => {
    const bars = makeDowntrendBars(252, 200);
    const result = checkSepaTemplate(bars);
    // Price will be well below 200 SMA
    expect(result.passes).toBe(false);
  });

  it("is deterministic — same input, same output", () => {
    const bars = makeUptrendBars(252, 100);
    const result1 = checkSepaTemplate(bars);
    const result2 = checkSepaTemplate(bars);
    expect(result1.passCount).toBe(result2.passCount);
    expect(result1.passes).toBe(result2.passes);
    result1.criteria.forEach((c, i) => {
      expect(c.passes).toBe(result2.criteria[i].passes);
    });
  });
});

/* ── Disqualification Tests ────────────────────────────── */

describe("checkDisqualifications", () => {
  it("disqualifies RSI > 80", () => {
    const bars = makeUptrendBars(252);
    const result = checkDisqualifications(bars, 85, null);
    expect(result.disqualified).toBe(true);
    expect(result.reasons.some((r) => r.includes("RSI"))).toBe(true);
  });

  it("disqualifies earnings within 3 days", () => {
    const bars = makeUptrendBars(252);
    const result = checkDisqualifications(bars, 55, 2);
    expect(result.disqualified).toBe(true);
    expect(result.reasons.some((r) => r.includes("Earnings"))).toBe(true);
  });

  it("passes with normal RSI and no earnings", () => {
    const bars = makeUptrendBars(252);
    const result = checkDisqualifications(bars, 55, 30);
    expect(result.disqualified).toBe(false);
    expect(result.reasons).toHaveLength(0);
  });

  it("disqualifies below falling 200 SMA", () => {
    const bars = makeDowntrendBars(252);
    const result = checkDisqualifications(bars, 40, null);
    expect(result.disqualified).toBe(true);
    expect(result.reasons.some((r) => r.includes("200 SMA"))).toBe(true);
  });
});

/* ── TV Consensus Points Tests ─────────────────────────── */

describe("tvConsensusPoints", () => {
  it("maps STRONG_BUY to 30", () => {
    expect(tvConsensusPoints("STRONG_BUY")).toBe(30);
  });

  it("maps BUY to 22", () => {
    expect(tvConsensusPoints("BUY")).toBe(22);
  });

  it("maps NEUTRAL to 10", () => {
    expect(tvConsensusPoints("NEUTRAL")).toBe(10);
  });

  it("maps STRONG_SELL to 0", () => {
    expect(tvConsensusPoints("STRONG_SELL")).toBe(0);
  });

  it("defaults undefined to 10 (neutral)", () => {
    expect(tvConsensusPoints(undefined)).toBe(10);
  });

  it("is case-insensitive", () => {
    expect(tvConsensusPoints("strong_buy")).toBe(30);
  });
});

/* ── Fundamental Points Tests ──────────────────────────── */

describe("fundamentalPoints", () => {
  it("scores high for strong growth", () => {
    const pts = fundamentalPoints({ epsGrowth: 30, revenueGrowth: 15 });
    expect(pts).toBe(15);
  });

  it("scores low for negative growth", () => {
    const pts = fundamentalPoints({ epsGrowth: -5, revenueGrowth: -2 });
    expect(pts).toBeLessThanOrEqual(5);
  });

  it("defaults to 7 for undefined data", () => {
    expect(fundamentalPoints(undefined)).toBe(7);
  });
});

/* ── Composite Score Tests ─────────────────────────────── */

describe("computeCompositeScore", () => {
  it("sums base + TV + fundamentals", () => {
    const score = computeCompositeScore(40, 30, 15, false);
    expect(score).toBe(85);
  });

  it("caps at 100", () => {
    const score = computeCompositeScore(55, 30, 15, true); // 100 * 1.1 = 110 → capped
    expect(score).toBe(100);
  });

  it("applies multi-scan bonus", () => {
    const without = computeCompositeScore(40, 20, 10, false);
    const withBonus = computeCompositeScore(40, 20, 10, true);
    expect(withBonus).toBeGreaterThan(without);
  });

  it("never goes below 0", () => {
    const score = computeCompositeScore(0, 0, 0, false);
    expect(score).toBe(0);
  });
});

/* ── Action Queue Classification Tests ─────────────────── */

describe("classifyActionQueue", () => {
  it("classifies ACTIONABLE when near pivot with high score", () => {
    const q = classifyActionQueue({
      score: 80, distanceToPivotPct: -2, volumeRatio: 1.0,
      rsi: 60, earningsDays: 30, priceBelowSma50: false, failedBreakout: false,
    });
    expect(q).toBe("ACTIONABLE");
  });

  it("classifies SETTING_UP when forming base", () => {
    const q = classifyActionQueue({
      score: 65, distanceToPivotPct: -8, volumeRatio: 0.7,
      rsi: 50, earningsDays: 30, priceBelowSma50: false, failedBreakout: false,
    });
    expect(q).toBe("SETTING_UP");
  });

  it("classifies DAMAGED when failed breakout", () => {
    const q = classifyActionQueue({
      score: 70, distanceToPivotPct: -3, volumeRatio: 1.0,
      rsi: 60, earningsDays: 30, priceBelowSma50: false, failedBreakout: true,
    });
    expect(q).toBe("DAMAGED");
  });

  it("classifies EXTENDED when RSI > 70", () => {
    const q = classifyActionQueue({
      score: 75, distanceToPivotPct: -1, volumeRatio: 1.5,
      rsi: 75, earningsDays: 30, priceBelowSma50: false, failedBreakout: false,
    });
    expect(q).toBe("EXTENDED");
  });

  it("classifies DAMAGED when below 50 SMA", () => {
    const q = classifyActionQueue({
      score: 60, distanceToPivotPct: -5, volumeRatio: 0.8,
      rsi: 40, earningsDays: null, priceBelowSma50: true, failedBreakout: false,
    });
    expect(q).toBe("DAMAGED");
  });
});

/* ── Volume Signal Tests ───────────────────────────────── */

describe("classifyVolumeSignal", () => {
  it("returns NEUTRAL for insufficient bars", () => {
    expect(classifyVolumeSignal(makeFlatBars(10))).toBe("NEUTRAL");
  });

  it("returns NEUTRAL for flat volume", () => {
    expect(classifyVolumeSignal(makeFlatBars(60))).toBe("NEUTRAL");
  });
});

/* ── Pivot + Explanation ───────────────────────────────── */

describe("detectPivot", () => {
  it("returns null for short series", () => {
    expect(detectPivot(makeFlatBars(5))).toBeNull();
  });

  it("is deterministic and reports distance below pivot", () => {
    const bars = makeUptrendBars(80, 100);
    // Force a clear pivot high a few bars ago
    bars[bars.length - 10].h = 200;
    bars[bars.length - 1].c = 180;
    const a = detectPivot(bars, 40);
    const b = detectPivot(bars, 40);
    expect(a).not.toBeNull();
    expect(a).toEqual(b);
    expect(a!.pivotPrice).toBe(200);
    expect(a!.distanceToPivotPct).toBeLessThan(0);
  });

  it("drops absurd pivots from actionable detection", () => {
    const bars = makeFlatBars(60, 0.3);
    bars[bars.length - 10].h = 5.2;
    const raw = detectPivot(bars, 40);
    expect(raw).not.toBeNull();
    expect(Math.abs(raw!.distanceToPivotPct)).toBeGreaterThan(
      MAX_ABS_PIVOT_DISTANCE_PCT
    );
    expect(detectActionablePivot(bars, 40)).toBeNull();
  });
});

describe("checkDisqualifications liquidity floors", () => {
  it(`rejects prices below $${MIN_SWING_PRICE}`, () => {
    const bars = makeFlatBars(220, 0.3);
    const r = checkDisqualifications(bars, 50, null);
    expect(r.disqualified).toBe(true);
    expect(r.reasons.some((x) => x.includes("swing minimum"))).toBe(true);
  });

  it("rejects thin average volume", () => {
    const bars = makeFlatBars(220, 50).map((b) => ({ ...b, v: 10_000 }));
    const r = checkDisqualifications(bars, 50, null);
    expect(r.disqualified).toBe(true);
    expect(r.reasons.some((x) => x.includes("thin"))).toBe(true);
  });

  it("rejects zero/missing average volume", () => {
    const bars = makeFlatBars(220, 50).map((b) => ({ ...b, v: 0 }));
    const r = checkDisqualifications(bars, 50, null);
    expect(r.disqualified).toBe(true);
    expect(r.reasons.some((x) => x.includes("thin"))).toBe(true);
  });
});

describe("buildDeterministicExplanation", () => {
  it("includes SEPA, RS, and pivot context", () => {
    const text = buildDeterministicExplanation({
      symbol: "NVDA",
      sepaPassCount: 7,
      baseScore: 48,
      relativeStrength: 72,
      volumeSignal: "ACCUMULATION",
      price: 140,
      sma50: 130,
      sma200: 120,
      pivotPrice: 150,
      distanceToPivotPct: -6.7,
    });
    expect(text).toContain("NVDA");
    expect(text).toContain("SEPA 7/8");
    expect(text).toContain("150.00");
    expect(text).toContain("accumulation");
  });
});

/* ── Determinism Guarantee ─────────────────────────────── */

describe("determinism", () => {
  it("produces identical results on repeated runs", () => {
    const bars = makeUptrendBars(252, 100);
    const spyBars = makeUptrendBars(252, 400);

    const r1 = runPreFilter("TEST", bars, spyBars, null);
    const r2 = runPreFilter("TEST", bars, spyBars, null);

    expect(r1.passes).toBe(r2.passes);
    expect(r1.baseScore.totalBaseScore).toBe(r2.baseScore.totalBaseScore);
    expect(r1.rsi14).toBe(r2.rsi14);
    expect(r1.relativeStrength).toBe(r2.relativeStrength);
    expect(r1.sepa.passCount).toBe(r2.sepa.passCount);
  });
});
