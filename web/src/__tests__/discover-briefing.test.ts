import { describe, it, expect } from "vitest";
import {
  classifyBriefingItems,
  buildTopActions,
  buildBriefingCopy,
  type BriefingCandidateInput,
} from "@/lib/services/discover-briefing";

function cand(
  partial: Partial<BriefingCandidateInput> & Pick<BriefingCandidateInput, "id" | "symbol">
): BriefingCandidateInput {
  return {
    stage: "WATCHLIST",
    score: 60,
    sepaPassCount: 7,
    relativeStrength: 55,
    volumeSignal: "NEUTRAL",
    setupType: "VCP",
    distanceToPivotPct: -12,
    earningsDays: null,
    planEntry: null,
    alertActive: false,
    addedAt: new Date(),
    ...partial,
  };
}

describe("classifyBriefingItems", () => {
  it("ranks near-pivot On Deck with plan as ADVANCE, not fluff promote", () => {
    const { approachingPivot } = classifyBriefingItems([
      cand({
        id: 1,
        symbol: "AAPL",
        stage: "ON_DECK",
        distanceToPivotPct: -1.1,
        planEntry: "$180-$182",
      }),
    ]);
    expect(approachingPivot[0].action).toBe("ADVANCE");
    expect(approachingPivot[0].urgency).toBe("NOW");
    expect(approachingPivot[0].note).toMatch(/advance to Actionable/i);
  });

  it("excludes far-below-pivot and near-pivot from New Qualified (dedup)", () => {
    const { newQualified, approachingPivot } = classifyBriefingItems([
      cand({
        id: 2,
        symbol: "CDT",
        distanceToPivotPct: -81,
        sepaPassCount: 5,
        addedAt: new Date(),
      }),
      cand({
        id: 3,
        symbol: "NEAR",
        distanceToPivotPct: -8,
        sepaPassCount: 7,
        addedAt: new Date(),
      }),
      cand({
        id: 4,
        symbol: "FRESH",
        distanceToPivotPct: -20,
        sepaPassCount: 7,
        addedAt: new Date(),
      }),
    ]);
    // CDT is too far from pivot; NEAR is in approachingPivot (dedup); FRESH qualifies
    expect(newQualified.map((x) => x.symbol)).toEqual(["FRESH"]);
    expect(approachingPivot.map((x) => x.symbol)).toContain("NEAR");
  });

  it("does not call SEPA 6/8 deteriorating", () => {
    const { deteriorating } = classifyBriefingItems([
      cand({
        id: 4,
        symbol: "JPM",
        sepaPassCount: 6,
        relativeStrength: 50,
        volumeSignal: "NEUTRAL",
      }),
    ]);
    expect(deteriorating).toHaveLength(0);
  });

  it("flags RS cliff / broken SEPA as structure risk", () => {
    const { deteriorating } = classifyBriefingItems([
      cand({
        id: 5,
        symbol: "WEAK",
        sepaPassCount: 3,
        relativeStrength: 20,
      }),
    ]);
    expect(deteriorating[0].action).toBe("REJECT");
    expect(deteriorating[0].note).toMatch(/remove/i);
  });

  it("earnings ≤2d is NOW and drops from near-pivot list", () => {
    const buckets = classifyBriefingItems([
      cand({
        id: 6,
        symbol: "EARN",
        stage: "ON_DECK",
        distanceToPivotPct: -2,
        earningsDays: 1,
        planEntry: "$10",
      }),
    ]);
    expect(buckets.earningsRisk[0].urgency).toBe("NOW");
    expect(buckets.approachingPivot.find((x) => x.id === 6)).toBeUndefined();
  });
});

describe("buildTopActions + copy", () => {
  it("surfaces concrete next moves ahead of quiet watch items", () => {
    const buckets = classifyBriefingItems([
      cand({
        id: 1,
        symbol: "AAPL",
        stage: "ON_DECK",
        distanceToPivotPct: -1,
        planEntry: "$180",
      }),
      cand({
        id: 2,
        symbol: "FAR",
        distanceToPivotPct: -20,
        addedAt: new Date(),
      }),
    ]);
    const top = buildTopActions(buckets);
    expect(top[0].symbol).toBe("AAPL");
    const copy = buildBriefingCopy({
      topActions: top,
      counts: { WATCHLIST: 1, ON_DECK: 1, ACTIONABLE: 0 },
      ...buckets,
    });
    expect(copy.headline).toMatch(/AAPL/);
    expect(copy.summary).not.toMatch(/Qualified →/);
  });
});
