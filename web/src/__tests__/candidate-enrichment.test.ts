/**
 * Unit tests for Discover Phase B enrichment JSON parsing + fallback.
 * No live Hermes required.
 */

import { describe, it, expect } from "vitest";
import {
  AGENT_TIMEOUT_CIRCUIT_BREAKER,
  AgentEnrichmentTimeoutError,
  isAgentTimeoutError,
  parseEnrichmentResult,
  resolveCandidateExplanation,
  buildEnrichmentPrompt,
  EVALUATE_CANDIDATE_SYSTEM_PROMPT,
} from "@/lib/services/candidate-enrichment";
import type { PreFilterResult } from "@/lib/services/scoring-engine";

function minimalPreFilter(symbol = "NVDA"): PreFilterResult {
  return {
    symbol,
    passes: true,
    sepa: {
      passCount: 7,
      totalCount: 8,
      passes: true,
      criteria: [
        {
          id: 1,
          label: "Price > SMA150",
          passes: true,
          actual: "yes",
          threshold: "required",
        },
      ],
    },
    disqualification: { disqualified: false, reasons: [] },
    baseScore: {
      totalBaseScore: 48,
      maAlignmentScore: 15,
      relativeStrengthScore: 15,
      volumePatternScore: 10,
      trendQualityScore: 8,
    },
    rsi14: 58,
    price: 198.5,
    sma50: 190,
    sma150: 175,
    sma200: 170,
    high52w: 220,
    low52w: 120,
    relativeStrength: 72,
    volumeRatio: 1.4,
  };
}

describe("parseEnrichmentResult", () => {
  it("parses evaluate-candidate explanation + pivot fields", () => {
    const text = JSON.stringify({
      symbol: "NVDA",
      companyName: "NVIDIA Corporation",
      tvConsensus: "BUY",
      setupType: "VCP",
      explanation:
        "NVDA — base 48/55, SEPA 7/8. Price holds above major MAs and is consolidating under the pivot. Watch a volume thrust; close below 50 SMA invalidates.",
      entryZone: "$215-$218",
      stopArea: "$188",
      targetArea: "$245",
      rewardToRisk: 2.6,
      sector: "Technology",
      earningsDays: 44,
      pivotPrice: 216.83,
      distanceToPivot: -8.46,
      trendStatus: "Uptrend intact",
    });

    const result = parseEnrichmentResult(text, "NVDA");
    expect(result).not.toBeNull();
    expect(result!.setupType).toBe("VCP");
    expect(result!.explanation).toContain("SEPA 7/8");
    expect(result!.setupReasoning).toContain("SEPA 7/8");
    expect(result!.pivotPrice).toBe(216.83);
    expect(result!.distanceToPivot).toBe(-8.46);
    expect(result!.trendDescription).toBe("Uptrend intact");
    expect(result!.companyName).toBe("NVIDIA Corporation");
  });

  it("extracts JSON from noisy agent output with fences", () => {
    const text = `Here is the enrichment:

\`\`\`json
{"setupType":"PULLBACK","tvConsensus":"NEUTRAL","explanation":"AAPL — base 40/55, SEPA 6/8. Pullback toward the 50 SMA with constructive RS. Watch reclaim of pivot; breakdown of 50 SMA invalidates.","pivotPrice":180.5,"distanceToPivot":-3.2}
\`\`\`
`;
    const result = parseEnrichmentResult(text, "AAPL");
    expect(result?.setupType).toBe("PULLBACK");
    expect(result?.pivotPrice).toBe(180.5);
    expect(result?.explanation).toContain("Pullback");
  });

  it("returns null when no JSON object is present", () => {
    expect(parseEnrichmentResult("sorry, tools failed", "XYZ")).toBeNull();
  });

  it("falls back to NONE when setupType missing", () => {
    const result = parseEnrichmentResult(
      '{"tvConsensus":"BUY","explanation":"Long enough qualitative note about SEPA and RS for fallback parsing path."}',
      "MSFT"
    );
    expect(result?.setupType).toBe("NONE");
    expect(result?.explanation).toContain("SEPA");
  });
});

describe("resolveCandidateExplanation", () => {
  const deterministic =
    "DET — SEPA 7/8, base 48/55. Deterministic fallback explanation for the card.";

  it("prefers agent explanation when long enough", () => {
    const resolved = resolveCandidateExplanation(
      {
        setupType: "VCP",
        explanation:
          "Agent explanation that clearly exceeds forty characters and references SEPA.",
      },
      deterministic
    );
    expect(resolved).toContain("Agent explanation");
  });

  it("uses setupReasoning when explanation missing", () => {
    const resolved = resolveCandidateExplanation(
      {
        setupType: "SEPA",
        setupReasoning:
          "Setup reasoning long enough to beat the forty character gate for agent text.",
      },
      deterministic
    );
    expect(resolved).toContain("Setup reasoning");
  });

  it("falls back to deterministic on null/short agent text", () => {
    expect(resolveCandidateExplanation(null, deterministic)).toBe(deterministic);
    expect(
      resolveCandidateExplanation({ setupType: "NONE", explanation: "short" }, deterministic)
    ).toBe(deterministic);
  });
});

describe("timeout circuit-breaker helpers", () => {
  it("detects AgentEnrichmentTimeoutError and abort messages", () => {
    expect(
      isAgentTimeoutError(new AgentEnrichmentTimeoutError("NVDA", 45_000))
    ).toBe(true);
    expect(isAgentTimeoutError(new Error("The operation was aborted"))).toBe(
      true
    );
    expect(isAgentTimeoutError(new Error("network reset"))).toBe(false);
  });

  it("exposes circuit breaker threshold of 3", () => {
    expect(AGENT_TIMEOUT_CIRCUIT_BREAKER).toBe(3);
  });
});

describe("evaluate-candidate prompt contract", () => {
  it("system prompt names evaluate-candidate and forbids SEPA re-score", () => {
    expect(EVALUATE_CANDIDATE_SYSTEM_PROMPT).toContain("evaluate-candidate");
    expect(EVALUATE_CANDIDATE_SYSTEM_PROMPT.toLowerCase()).toContain(
      "do not re-compute"
    );
    expect(EVALUATE_CANDIDATE_SYSTEM_PROMPT).toContain("explanation");
  });

  it("user prompt includes pre-computed SEPA/base/pivot and required fields", () => {
    const prompt = buildEnrichmentPrompt(
      minimalPreFilter(),
      { regime: "RISK_ON", scanGuidance: "Favor leaders" },
      { pivotPrice: 216.83, distanceToPivotPct: -8.46, volumeSignal: "ACCUMULATION" }
    );
    expect(prompt).toContain("evaluate-candidate");
    expect(prompt).toContain("NVDA");
    expect(prompt).toContain("48/55");
    expect(prompt).toContain("7/8");
    expect(prompt).toContain("216.83");
    expect(prompt).toContain('"explanation"');
    expect(prompt).toContain("pivotPrice");
    expect(prompt).toContain("Do NOT re-score SEPA");
  });
});
