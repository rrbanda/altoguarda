import { describe, expect, it } from "vitest";
import { HERMES_PROMPTS } from "@/lib/hermes-prompts.config";
import {
  buildAnalysisUserPrompt,
  formatPortfolioContext,
  formatRegimeContext,
  isAnalysisSkillLoad,
} from "@/lib/analysis/analysis-prompt";

describe("isAnalysisSkillLoad", () => {
  it("accepts skill_view of the analysis skill", () => {
    expect(
      isAnalysisSkillLoad(
        "skill_view",
        '{"name":"multi-perspective-analysis"}',
      ),
    ).toBe(true);
  });

  it("rejects a different skill and a market tool that merely mentions the name", () => {
    expect(isAnalysisSkillLoad("skill_view", "morning-briefing")).toBe(false);
    expect(
      isAnalysisSkillLoad("get_historical_data", "multi-perspective-analysis"),
    ).toBe(false);
  });
});

describe("buildAnalysisUserPrompt", () => {
  it("names the skill load and keeps a new position in the new-opportunity category", () => {
    const prompt = buildAnalysisUserPrompt({
      symbol: "AAPL",
      hasExistingPosition: false,
      setupType: "VCP",
      entryPrice: 180,
      portfolioContext: "Equity: not provided.",
      regimeContext: "Label: CAUTIOUS.",
    });
    expect(prompt).toContain("skill_view");
    expect(prompt).toContain("Do not POST /api/proposals");
    expect(prompt).toContain("STRONG_BUY, BUY, WAIT, AVOID_NEW_LONG");
    expect(prompt).toContain("Setup type: VCP");
    expect(prompt).toContain("Suggested entry: $180");
    expect(prompt).not.toContain("HOLD, REVIEW_EXISTING, SELL");
  });

  it("uses the existing-position verdicts and does not invent lessons", () => {
    const prompt = buildAnalysisUserPrompt({
      symbol: "MSFT",
      hasExistingPosition: true,
      portfolioContext: "Already hold 10 shares of MSFT.",
      regimeContext: "not provided",
    });
    expect(prompt).toContain("HOLD, REVIEW_EXISTING, SELL");
    expect(prompt).toContain("Do not invent a lesson");
    expect(prompt).toContain("No Discover levels were provided");
  });
});

describe("formatPortfolioContext", () => {
  it("states missing balances and the focused position", () => {
    const text = formatPortfolioContext({
      equity: null,
      cash: null,
      focusSymbol: "aapl",
      positions: [
        {
          symbol: "AAPL",
          quantity: 12,
          avgEntryPrice: "190.5",
          currentStop: "180",
          targetPrice: null,
        },
      ],
    });
    expect(text).toContain("Do not invent equity or cash");
    expect(text).toContain("12 shares of AAPL");
    expect(text).toContain("$190.50");
  });
});

describe("formatRegimeContext", () => {
  it("does not pretend a missing snapshot is a regime", () => {
    expect(formatRegimeContext(null)).toContain("not provided");
  });
});

describe("analysis system prompt", () => {
  it("requires the skill load and forbids a silent proposal", () => {
    const system = HERMES_PROMPTS.analysis.system;
    expect(system).toContain("skill_view");
    expect(system).toContain("multi-perspective-analysis");
    expect(system).toContain("Do not POST /api/proposals");
    expect(system).toContain("REVIEW");
  });
});
