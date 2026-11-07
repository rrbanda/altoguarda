import { describe, expect, it } from "vitest";
import {
  classifyTape,
  evaluateEntryPreflight,
  gateAfterReconciliation,
  isQuoteFeedStale,
  nextPeak,
  operatorMayOpen,
  QUOTE_MAX_AGE_MS,
  RECONCILIATION_MAX_AGE_MS,
} from "@/lib/trading/decision-rules";

const now = Date.parse("2026-11-06T15:00:00.000Z");

function openBook(overrides: Partial<Parameters<typeof evaluateEntryPreflight>[0]> = {}) {
  return evaluateEntryPreflight({
    now,
    gateStatus: "OPEN",
    reconciliationClean: true,
    reconciliationAt: now - 60_000,
    regime: "RISK_ON",
    regimeAt: now - 60_000,
    quoteAt: now - 5_000,
    requireQuote: true,
    tradingMode: "PAPER",
    autoApprove: false,
    ...overrides,
  });
}

describe("decision row rules", () => {
  it("keeps the equity peak when the current equity is lower", () => {
    expect(nextPeak(100, 90)).toBe(100);
    expect(nextPeak(null, 90)).toBe(90);
  });

  it("does not reopen a kill switch when reconciliation is clean", () => {
    expect(gateAfterReconciliation("KILL_SWITCH", false)).toMatchObject({
      status: "CLOSED",
      source: "KILL_SWITCH",
    });
  });

  it("closes on a critical mismatch and opens a startup gate when the book is clean", () => {
    expect(gateAfterReconciliation("STARTUP", true).status).toBe("CLOSED");
    expect(gateAfterReconciliation("STARTUP", false).status).toBe("OPEN");
    expect(gateAfterReconciliation(null, false).status).toBe("OPEN");
  });

  it("refuses to open the gate when reconciliation is missing or stale", () => {
    expect(operatorMayOpen({ reconciliationClean: false, reconciliationAt: now, now }).opened).toBe(false);
    expect(operatorMayOpen({
      reconciliationClean: true,
      reconciliationAt: now - RECONCILIATION_MAX_AGE_MS - 1,
      now,
    }).opened).toBe(false);
    expect(operatorMayOpen({ reconciliationClean: true, reconciliationAt: now - 1_000, now }).opened).toBe(true);
  });

  it("blocks a new entry when the gate is closed, the quote is old, or the regime is OFF", () => {
    expect(openBook().allowed).toBe(true);
    expect(openBook({ gateStatus: "CLOSED" }).allowed).toBe(false);
    expect(openBook({ gateStatus: null }).allowed).toBe(false);
    expect(openBook({ quoteAt: now - QUOTE_MAX_AGE_MS - 1 }).reason).toContain("stale");
    expect(openBook({ regime: "OFF" }).allowed).toBe(false);
  });

  it("refuses paper auto-approve when the server mode is LIVE", () => {
    expect(openBook({ tradingMode: "LIVE", autoApprove: true }).reason).toContain("LIVE");
    expect(openBook({ tradingMode: "LIVE", autoApprove: false }).allowed).toBe(true);
  });

  it("does not call a quote stale outside the cash session", () => {
    const sunday = new Date("2026-11-08T15:00:00.000Z");
    expect(isQuoteFeedStale(null, sunday)).toBe(false);
    const fridayOpen = new Date("2026-11-06T15:00:00.000Z");
    expect(isQuoteFeedStale(null, fridayOpen)).toBe(true);
  });

  it("classifies the broker tape into one label", () => {
    expect(classifyTape({ price: 90, sma50: 100, sma200: 110, vix: 32, spyChange: -1 })).toBe("OFF");
    expect(classifyTape({ price: 120, sma50: 110, sma200: 100, vix: 14, spyChange: 0.4 })).toBe("RISK_ON");
  });
});
