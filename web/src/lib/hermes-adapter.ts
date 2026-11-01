/**
 * Hermes Agent ChatModel adapter for @assistant-ui/react.
 *
 * Architecture (from agent-chat-interface/SKILL.md):
 *   Browser (React) ←SSE→ Next.js API (relay) ←WebSocket→ Hermes
 *
 * This adapter sends user messages to the Next.js API route (/api/chat)
 * which relays to Hermes via WebSocket and streams events back as SSE.
 *
 * While Hermes is not yet connected, this uses a mock implementation
 * that simulates agent responses with realistic trading context.
 */

import type { ChatModelAdapter, ChatModelRunOptions, ChatModelRunResult } from "@assistant-ui/react";

const SIMULATED_RESPONSES: Record<string, string> = {
  default: `I'm the Altoguarda agent. I can help you with:

• **Portfolio status** — check your positions, P&L, and risk levels
• **Market scanning** — find VCP and pullback setups
• **Trade planning** — evaluate candidates and draft trade plans
• **Risk analysis** — review portfolio heat and circuit breakers
• **Morning briefing** — get your pre-market summary

What would you like to know?`,

  portfolio: `Let me check your current positions...

You have **3 open positions** with a total heat of **1.8%** (within the 3.0% RISK_ON limit):

| Symbol | Entry | Current | P&L | R |
|--------|-------|---------|-----|---|
| AAPL | $196.20 | $199.80 | +$306.00 | +1.2R |
| MSFT | $420.00 | $415.50 | -$135.00 | -0.3R |
| NVDA | $142.50 | $145.00 | +$100.00 | +0.5R |

**Net unrealized P&L:** +$271.00 (+1.08%)

All positions have confirmed stop-loss orders. NVDA stop has been trailed to breakeven at $142.50.

Would you like me to evaluate any position in detail, or trail a stop?`,

  scan: `Running the morning scan across the US equities universe...

**Market Regime: RISK_ON** (SPY +0.42%, Breadth 64%, VIX 13.2)

Found **12 candidates** matching VCP and pullback criteria:

1. **AEHR** — Score 87 — VCP (4 contractions, 2.1% tight) — RS 87
2. **ONON** — Score 82 — Pullback to 21 EMA — RS 82
3. **CELH** — Score 78 — VCP (3 contractions) — RS 78
4. **SMCI** — Score 75 — Breakout from 8-week base — RS 75
5. **PLTR** — Score 72 — Pullback to 50 SMA — RS 72

AEHR is within 1.2% of the pivot at $28.75 — closest to actionable.

Want me to evaluate AEHR in detail, or add any candidates to the watchlist?`,

  risk: `**Portfolio Risk Summary**

| Metric | Current | Limit | Status |
|--------|---------|-------|--------|
| Daily P&L | -0.19% | -2.0% | ✅ OK |
| Drawdown | -1.2% | -6.0% | ✅ OK |
| Portfolio Heat | 1.8% | 3.0% | ⚠️ WARN (90%) |
| Open Positions | 3 | 6 | ✅ OK |

**Sector exposure:** Technology 2/2 (at limit), Consumer Discretionary 0/2, Healthcare 0/2

Portfolio heat is approaching the RISK_ON maximum. Adding another position would push heat to ~2.55%. One more trade is possible but would leave minimal room.

Recommendation: Consider tightening stops on AAPL or NVDA to reduce heat before adding new exposure.`,
};

function matchResponse(userMessage: string): string {
  const lower = userMessage.toLowerCase();
  if (lower.includes("portfolio") || lower.includes("position") || lower.includes("holding"))
    return SIMULATED_RESPONSES.portfolio;
  if (lower.includes("scan") || lower.includes("setup") || lower.includes("opportunity") || lower.includes("candidate"))
    return SIMULATED_RESPONSES.scan;
  if (lower.includes("risk") || lower.includes("heat") || lower.includes("circuit") || lower.includes("drawdown"))
    return SIMULATED_RESPONSES.risk;
  return SIMULATED_RESPONSES.default;
}

/**
 * Mock Hermes adapter — simulates streaming agent responses.
 * Replace with real Hermes WebSocket relay when backend is available.
 */
export const hermesModelAdapter: ChatModelAdapter = {
  async *run({ messages, abortSignal }: ChatModelRunOptions) {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
    const userText =
      lastUserMsg?.content
        .filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join(" ") ?? "";

    const fullResponse = matchResponse(userText);

    // Simulate streaming character by character (grouped in chunks)
    const words = fullResponse.split(" ");
    let accumulated = "";

    for (let i = 0; i < words.length; i++) {
      if (abortSignal.throwIfAborted) {
        try { abortSignal.throwIfAborted(); } catch { return; }
      }

      accumulated += (i > 0 ? " " : "") + words[i];

      // Yield every 3 words to simulate realistic chunk streaming
      if (i % 3 === 2 || i === words.length - 1) {
        yield {
          content: [{ type: "text" as const, text: accumulated }],
        };
        await new Promise((r) => setTimeout(r, 30 + Math.random() * 40));
      }
    }
  },
};
