---
name: manage-trading-plan
description: >
  Manage the user's trading plan: view, add/remove symbols, adjust risk
  overrides, and draft proposals for symbols in the plan. The trading plan
  defines which stocks/ETFs the user wants to swing trade and any risk
  parameter overrides. This skill uses relay-side tools (get_trading_plan,
  update_trading_plan, draft_proposal) that execute in the web relay process
  and have direct database access. It does NOT use momentum-mcp or
  code execution.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Strategy, Portfolio, Plan, Swing-Trading, Chat]
    related_skills: [agent-conversation, draft-trade-plan, risk-sizing, evaluate-setup]
---

# Manage Trading Plan

The trading plan is the user's declaration of intent: which symbols to trade,
which strategy to follow, and any risk parameter adjustments. It is stored in
the web app's PostgreSQL database and is the primary input to the universe
builder (scan pipeline) and the risk engine.

## Available Tools

These are **relay-side tools** — they execute in the Next.js process, not via
MCP. They appear in the chat completions `tools` array. Call them by name.

| Tool | Purpose | Parameters |
|------|---------|------------|
| `get_trading_plan` | Read the current plan | None |
| `update_trading_plan` | Set symbols or risk overrides | `symbols?: string[]`, `riskOverrides?: object`, `notes?: string` |
| `draft_proposal` | Create a risk-gated trade proposal | `symbol`, `side`, `setupType`, `entryPrice`, `stopPrice`, `targetPrice`, `rationale?`, `catalyst?` |

## When to Use This Skill

- User asks to set up their trading universe ("I want to trade AAPL, NVDA, QQQ")
- User asks to see, add, or remove symbols from their plan
- User asks to change risk parameters for their strategy
- User asks to draft a quick proposal from a chat conversation

For full multi-perspective analysis and formal trade plans, use
`evaluate-setup` → `multi-perspective-analysis` → `draft-trade-plan` instead.
This skill handles the lightweight in-chat path.

## Workflow: Setting Up a Trading Plan

### Step 1 — Understand the user's intent

Ask what they want to trade. Accept:
- Individual tickers: "AAPL, NVDA, MSFT"
- ETFs: "QQQ, SPY, IWM" (the plan allows ETFs even though the autonomous pipeline filters them)
- Sectors: "I want to trade tech stocks" → suggest specific tickers

### Step 2 — Read existing plan

Call `get_trading_plan` to see what's already configured.

If the user has an existing plan with symbols, show them what's there
before making changes. Ask if they want to replace or add to it.

### Step 3 — Update the plan

Call `update_trading_plan` with the full symbol list (replaces existing).
To add symbols, merge with the existing list. To remove, filter them out.

Constraints enforced by the service:
- Max 50 symbols
- Symbols must be 1-5 uppercase letters
- Duplicates are removed automatically

### Step 4 — Confirm

Show the updated plan back to the user with a summary:
- Number of symbols
- Strategy name (Momentum Breakout)
- Any risk overrides in effect

## Workflow: Drafting a Quick Proposal

When the user wants to enter a trade from the chat, use `draft_proposal`.
This is the lightweight path — it runs position sizing and the risk gate
but does NOT require the full multi-perspective-analysis pipeline.

### Prerequisites

Before drafting, you should have:
1. A symbol to trade
2. Entry, stop, and target price levels (from your analysis or the user)
3. A setup type (VCP, PULLBACK, BREAKOUT, etc.)

If the user just says "buy AAPL," ask for the entry approach:
- "What's your entry level?" or analyze current price action to suggest one
- "Where would you place the stop?" or identify the structural support
- "What's your target?" or calculate based on R:R

### Drafting

Call `draft_proposal` with the required parameters. The tool:
1. Fetches current equity and risk config from the broker
2. Merges the plan's risk overrides with the base config
3. Computes position size via `computePositionSize()`
4. Runs the proposal through the 15-check risk gate
5. Returns the proposal with ALLOW, BLOCK, or REQUIRES_REVIEW

### After Drafting

- If **ALLOW**: Tell the user the proposal is ready for review. The UI
  renders an interactive ProposalCard with Approve/Reject buttons.
  You CANNOT approve it — only the human can.
- If **BLOCK**: Explain which risk checks failed and why. Suggest adjustments
  (wider stop = smaller size, wait for heat to decrease, etc.).
- If **REQUIRES_REVIEW**: Explain the flags. The user can still approve
  but should review the concerns.

## Risk Override Parameters

Users can adjust these via `update_trading_plan` (riskOverrides field):

| Parameter | Default | Description |
|-----------|---------|-------------|
| `maxPositions` | 6 | Maximum concurrent positions |
| `maxTradeRiskPct` | 1% | Max risk per trade as % of equity |
| `minRewardToRisk` | 2.0 | Minimum R:R ratio |
| `maxSinglePositionPct` | 20% | Max position size as % of equity |
| `riskPctRiskOn` | 0.75% | Per-trade risk in RISK_ON regime |
| `riskPctCautious` | 0.25% | Per-trade risk in CAUTIOUS regime |

Other RiskConfig parameters can also be overridden. The plan overrides
are merged on top of the global config at proposal time.

## What This Skill Does NOT Do

- Does NOT submit orders to any broker
- Does NOT approve proposals (human approval required)
- Does NOT bypass the risk gate or any safety checks
- Does NOT access momentum-mcp tools (use evaluate-setup for market data)
- Does NOT modify the global risk config (only per-plan overrides)

## Verification

- `get_trading_plan` returns the current plan without errors
- `update_trading_plan` persists changes (verify with a follow-up get)
- `draft_proposal` returns a valid proposalId and risk gate decision
- Blocked proposals explain which checks failed
- The user is never told a trade was executed — only that a proposal was created
