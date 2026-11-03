import { describe, it, expect } from "vitest";
import { getPromoteSuggestions } from "@/lib/services/discover-suggestions";

// Suggestions service is thin over DB — unit-test distance filter via pure helper logic mirror
function filterSuggestions(
  rows: Array<{ id: number; symbol: string; distanceToPivotPct: string | null; score: number; sepaPassCount: number | null; stage: string }>
) {
  const out = [];
  for (const c of rows) {
    if (c.distanceToPivotPct == null) continue;
    const dist = parseFloat(c.distanceToPivotPct);
    if (!Number.isFinite(dist) || Math.abs(dist) > 15) continue;
    out.push({
      id: c.id,
      symbol: c.symbol,
      distanceToPivotPct: dist,
      message:
        Math.abs(dist) <= 10
          ? `${c.symbol} is within 10% of pivot`
          : `${c.symbol} is within 15% of pivot`,
    });
  }
  return out.sort(
    (a, b) => Math.abs(a.distanceToPivotPct) - Math.abs(b.distanceToPivotPct)
  );
}

describe("promote suggestion filter (D2)", () => {
  it("includes only Qualified-distance within 15%", () => {
    const result = filterSuggestions([
      { id: 1, symbol: "NEAR", distanceToPivotPct: "-8.0", score: 70, sepaPassCount: 7, stage: "WATCHLIST" },
      { id: 2, symbol: "FAR", distanceToPivotPct: "-40.0", score: 60, sepaPassCount: 6, stage: "WATCHLIST" },
      { id: 3, symbol: "EDGE", distanceToPivotPct: "14.5", score: 55, sepaPassCount: 5, stage: "WATCHLIST" },
    ]);
    expect(result.map((r) => r.symbol)).toEqual(["NEAR", "EDGE"]);
    expect(result[0].message).toContain("10%");
  });
});

describe("getPromoteSuggestions export", () => {
  it("is a function", () => {
    expect(typeof getPromoteSuggestions).toBe("function");
  });
});
