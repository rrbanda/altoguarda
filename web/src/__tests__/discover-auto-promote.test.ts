import { describe, it, expect } from "vitest";
import {
  shouldAutoPromoteToOnDeck,
  AUTO_PROMOTE_PIVOT_PCT,
} from "@/lib/services/discover-auto-promote";

describe("shouldAutoPromoteToOnDeck", () => {
  it(`promotes WATCHLIST within ${AUTO_PROMOTE_PIVOT_PCT}% of pivot`, () => {
    expect(shouldAutoPromoteToOnDeck("WATCHLIST", 9.5)).toBe(true);
    expect(shouldAutoPromoteToOnDeck("WATCHLIST", -8)).toBe(true);
    expect(shouldAutoPromoteToOnDeck("WATCHLIST", 10)).toBe(true);
  });

  it("does not promote beyond 10% or non-Qualified stages", () => {
    expect(shouldAutoPromoteToOnDeck("WATCHLIST", 10.1)).toBe(false);
    expect(shouldAutoPromoteToOnDeck("WATCHLIST", 15)).toBe(false);
    expect(shouldAutoPromoteToOnDeck("ON_DECK", 5)).toBe(false);
    expect(shouldAutoPromoteToOnDeck("ACTIONABLE", 2)).toBe(false);
    expect(shouldAutoPromoteToOnDeck("WATCHLIST", null)).toBe(false);
    expect(shouldAutoPromoteToOnDeck("WATCHLIST", Number.NaN)).toBe(false);
  });
});
