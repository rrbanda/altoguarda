import { describe, it, expect } from "vitest";
import {
  extractAnalysisResultJson,
  normalizeConviction,
} from "@/lib/services/analysis-result-parse";

describe("extractAnalysisResultJson", () => {
  it("reads fenced JSON with convictionRating", () => {
    const text = `Done.\n\`\`\`json\n{"convictionRating":"BUY","bullCase":"up"}\n\`\`\`\n`;
    const r = extractAnalysisResultJson(text);
    expect(r?.convictionRating).toBe("BUY");
    expect(r?.bullCase).toBe("up");
  });

  it("returns null without convictionRating", () => {
    expect(extractAnalysisResultJson('{"foo":1}')).toBeNull();
  });
});

describe("normalizeConviction", () => {
  it("maps Overweight to BUY and REVIEW", () => {
    expect(normalizeConviction("Overweight")).toBe("BUY");
    expect(normalizeConviction("review")).toBe("REVIEW");
    expect(normalizeConviction("STRONG BUY")).toBe("STRONG_BUY");
  });
});
