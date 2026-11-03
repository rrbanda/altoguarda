import { describe, expect, it } from "vitest";
import {
  hasAnalysisContent,
  runToAnalysisEntry,
} from "@/lib/analysis/run-to-entry";
import type { PersistedAnalysisRun } from "@/lib/hooks/use-analysis";

function baseRun(
  patch: Partial<PersistedAnalysisRun> = {}
): PersistedAnalysisRun {
  return {
    runId: "ar_test_1",
    symbol: "SOXL",
    status: "COMPLETED",
    setupType: "SEPA",
    entryPriceHint: "40",
    stopPriceHint: "36",
    targetPriceHint: "48",
    convictionRating: "BUY",
    resultPayload: null,
    startedAt: "2026-11-03T12:00:00.000Z",
    ...patch,
  };
}

describe("runToAnalysisEntry", () => {
  it("maps hints and conviction when payload is empty", () => {
    const entry = runToAnalysisEntry(baseRun());
    expect(entry.runId).toBe("ar_test_1");
    expect(entry.proposalId).toBeNull();
    expect(entry.symbol).toBe("SOXL");
    expect(entry.setupType).toBe("SEPA");
    expect(entry.entryPrice).toBe(40);
    expect(entry.stopPrice).toBe(36);
    expect(entry.targetPrice).toBe(48);
    expect(entry.convictionRating).toBe("BUY");
    expect(hasAnalysisContent(entry)).toBe(true);
  });

  it("prefers payload levels and identity over hints", () => {
    const entry = runToAnalysisEntry(
      baseRun({
        resultPayload: {
          entryPrice: 41.5,
          stopPrice: 37,
          targetPrice: 50,
          setupType: "VCP",
          bullCase: "momentum",
          instrumentIdentity: {
            companyName: "Direxion Daily Semiconductor Bull 3X Shares",
            sector: "ETF",
            industry: "Leveraged",
            exchange: "ARCA",
          },
        },
      })
    );
    expect(entry.entryPrice).toBe(41.5);
    expect(entry.setupType).toBe("VCP");
    expect(entry.companyName).toContain("Semiconductor");
    expect(entry.bullCase).toBe("momentum");
    expect(hasAnalysisContent(entry)).toBe(true);
  });

  it("marks empty failed runs as without analysis content", () => {
    const entry = runToAnalysisEntry(
      baseRun({
        status: "FAILED",
        convictionRating: null,
        resultPayload: null,
        errorMessage: "agent timeout",
      })
    );
    expect(entry.runStatus).toBe("FAILED");
    expect(entry.errorMessage).toBe("agent timeout");
    expect(hasAnalysisContent(entry)).toBe(false);
  });
});
