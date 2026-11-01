---
name: draft-trade-plan
description: >
  Assemble a complete, actionable trade plan from the outputs of
  evaluate-setup, analyze-catalysts, and risk-sizing. The trade plan is the
  final document presented for human approval. It contains exact order
  instructions, protective exits, time limits, and conditions for
  invalidation. Output is a typed proposal — this skill does NOT submit
  orders or access broker credentials.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Trade-Plan, Order, Proposal, Swing-Trading]
    related_skills: [evaluate-setup, risk-sizing, analyze-catalysts, manage-position]
---

# Draft Trade Plan

This is the culmination of the analysis pipeline. The trade plan must be
complete enough that someone could execute it mechanically without any
additional analysis.

**All policy values (R:R minimums, position limits, earnings blackout) are
in `references/CONFIG.md`. Read that file for current thresholds. Numbers
in examples below are illustrative, not policy.**

## Prerequisites

All of these must be completed and referenced:
1. `assess-market-regime` — current regime and exposure guidance
2. `scan-market` — candidate identified and in watchlist
3. `evaluate-setup` — GO verdict with exact levels
4. `multi-perspective-analysis` — 6-phase analysis producing BUY or STRONG_BUY
   conviction rating. This provides the enriched data (analystReports, bullCase,
   bearCase, debateSummary, riskAssessment, convictionRating) that MUST be
   included in the proposal POST body. If the analysis produced HOLD,
   UNDERWEIGHT, or SELL — do NOT draft a plan.
5. `analyze-catalysts` — catalyst assessment (POSITIVE or NEUTRAL)
6. `risk-sizing` — position size calculated and constraints passed

If ANY prerequisite is missing or produced a blocking result (NO_GO, RISK_OFF,
BLOCKED, HOLD, UNDERWEIGHT, SELL), do not draft a plan. Return the reason.

## Step 1 — Construct the Entry Order

### Entry method selection

| Setup type | Preferred entry | Order type | How it works |
|------------|----------------|------------|--------------|
| Pullback to support | Buy at the support level | LIMIT order at support price | You're buying at a pre-defined level. If it doesn't get there, no fill. |
| VCP at pivot | Buy on breakout above pivot | BUY STOP order above pivot | Triggers only when price rises to your level. Confirms breakout before buying. |
| Breakout (already occurred) | Buy on pullback to breakout level | LIMIT order at former resistance | Former resistance becomes support. Wait for re-test. |
| PEAD re-entry | Buy at pullback low | LIMIT order at low of post-earnings range | Buying the dip within a confirmed positive earnings reaction. |

### Entry order details

Specify ALL of the following:
- **Symbol**: Exact ticker
- **Side**: BUY (long only — no shorting in V1)
- **Quantity**: From risk-sizing (exact share count)
- **Order type**: LIMIT or BUY_STOP
- **Price**: Exact limit price or stop-trigger price
- **Time in force**: DAY or GTC (Good Til Cancelled)
  - Use DAY for entries you want to evaluate daily (expires at market close)
  - Use GTC for entries at specific levels where you're willing to wait
    (Broker GTC orders remain active for up to 90 calendar days until filled
    or cancelled — monitor and cancel stale orders manually)
- **Entry window expiry**: YOUR self-imposed maximum time this entry is valid,
  independent of the GTC duration. If not filled within this window, the setup
  may have changed and should be re-evaluated. Recommended: 1-3 trading days
  for pullback entries, 1 day for breakout entries. Cancel the order if your
  entry window expires even if the GTC order is still active.

### Entry validation conditions

These must be TRUE at the moment of fill for the trade to remain valid:

1. Market regime has not deteriorated to RISK_OFF since the plan was drafted.
2. The stock has not gapped significantly (> 3% past entry level).
3. Volume is not abnormally low (< 30% of average — thin market, bad fills).
4. No negative news has emerged since the plan was drafted.
5. The stop level is still logical (support hasn't been broken).

If any condition fails at fill time, the plan should be invalidated and
the order cancelled.

## Step 2 — Construct Protective Exit Orders

Every position MUST have protective exits defined BEFORE entry. No exceptions.

### Stop-loss order

- **Type**: STOP order (market sell when stop price is triggered)
- **Stop price**: From evaluate-setup (structural level)
- **Quantity**: Full position (all shares)
- **Time in force**: GTC
- **Placement**: Submit immediately after entry fill confirmation

**Stop-market vs stop-limit** (per Fidelity and Schwab guidance):
- **STOP (market)**: When triggered, becomes a market order. Execution is
  virtually guaranteed, but the fill price is NOT guaranteed. In a gap-down
  or fast-moving market, you may fill well below your stop price. This is
  generally preferred for swing-trade protection because getting OUT is more
  important than getting a perfect price.
- **STOP-LIMIT**: When triggered, becomes a limit order. The fill price IS
  guaranteed (won't be worse than your limit), but execution is NOT guaranteed.
  If the stock gaps below your limit price, the order may never fill, leaving
  you with an unprotected position — potentially much worse than a bad fill.

For most swing trades, use STOP (market). Accept that gap-past-stop risk exists
and that fills may be imperfect. In orderly declines (the majority of cases),
the stop will fill near your price. Use stop-limit only when you specifically
prefer no fill over a bad fill (rare for protective stops).

The broker supports both: omit `limit_price` in the `stop_loss` object for a
stop-market, or include it for a stop-limit.

### Take-profit target order

- **Type**: LIMIT sell at target price
- **Price**: From evaluate-setup (first resistance level or measured move)
- **Quantity**: Full position (or partial — see below)
- **Time in force**: GTC

### Bracket order approach

If the broker supports bracket orders (The broker does via `order_class: "bracket"`),
submit entry + stop + target as a single bracket order. This is an OTOCO
(One Triggers OCO) — the entry triggers two exit orders that cancel each other:

```
Broker bracket order:
  {
    "symbol": "AAPL",
    "side": "buy",
    "type": "limit",
    "limit_price": "180.00",
    "qty": "41",
    "time_in_force": "day",
    "order_class": "bracket",
    "take_profit": {"limit_price": "196.00"},
    "stop_loss": {"stop_price": "174.00"}
  }
```

This creates three linked orders: the entry buy, a sell limit at the target,
and a sell stop at the stop-loss. The exit orders activate only after the
entry fills completely. When one exit fills, the other is automatically cancelled.

**Important Broker bracket order constraints:**
- Extended hours are NOT supported (`extended_hours` must be false)
- Time in force must be `day` or `gtc` (not IOC, FOK, etc.)
- `take_profit.limit_price` must be above `stop_loss.stop_price` for a buy
- If take-profit partially fills, stop-loss auto-adjusts to remaining quantity
- Use `PATCH /v2/orders/{id}` to update limit/stop prices on active brackets
- Add `limit_price` to `stop_loss` object for a stop-limit instead of stop-market

This is the safest approach — the protection is broker-managed and atomic.

### Partial profit-taking (optional advanced approach)

For higher-conviction trades, consider selling in tranches:
- Sell 50% at the first target (1.5-2R)
- Move stop to breakeven on remaining 50%
- Let the rest run toward the second target (3-4R)

This locks in a partial win while giving the trade room to become a big winner.
If using this approach, specify it in the plan:

```
Exit plan:
  Tranche 1: SELL LIMIT 20 shares at $196.00 (first target)
  After Tranche 1 fills: Modify stop to $180.00 (breakeven)
  Tranche 2: SELL LIMIT 21 shares at $210.00 (second target)
  Time stop: If Tranche 2 not hit in 15 trading days, exit at market.
```

## Step 3 — Define Time Stops

Swing trades have a defined holding window. If the trade isn't working within
the expected timeframe, something is wrong and capital is better deployed elsewhere.

| Setup type | Expected holding period | Time stop |
|------------|------------------------|-----------|
| Pullback | 3-10 trading days | Exit at market if not profitable after 10 days |
| VCP breakout | 2-8 trading days | Exit if it hasn't moved 1R in 5 days |
| Base breakout | 3-12 trading days | Exit if it fails back below breakout level within 3 days |
| PEAD | 5-15 trading days | Exit after 15 days regardless (drift effect fades) |

Time stops prevent "dead money" — a position that isn't losing but isn't
winning, tying up capital that could be used elsewhere.

## Step 4 — Define Invalidation Conditions

Specify exactly what would make you exit BEFORE the stop is hit:

1. **Volume reversal**: If the stock drops on volume > 2× average on any day,
   consider exiting even if stop isn't hit. This signals institutional selling.
2. **Breakout failure**: If a breakout entry closes back below the breakout
   level the next day, exit immediately — don't wait for stop.
3. **Regime change**: If assess-market-regime downgrades to RISK_OFF, evaluate
   whether to tighten stops on all positions or exit weak ones.
4. **Negative catalyst**: Surprise negative news (downgrade, investigation,
   guidance cut) — re-evaluate immediately, don't mechanically wait for stop.
5. **Earnings surprise**: If earnings date moves closer than expected and is
   now within 3 days, exit before the report.

## Step 5 — Pre-Submission Checklist

Before presenting for approval, verify:

- [ ] Account has sufficient buying power for the position
- [ ] Position doesn't exceed 20% of equity
- [ ] Portfolio heat is within regime limits after adding this trade
- [ ] No existing position in the same symbol
- [ ] No more than 2 positions in the same sector
- [ ] Entry price is within 2% of the most recent quote
- [ ] Stop level is below a structural support level (not arbitrary)
- [ ] Risk/reward ratio is ≥ 2:1
- [ ] No earnings within 3 trading days
- [ ] Market is open or will open within the entry window
- [ ] All order parameters are valid for the broker (broker)

## Output — The Complete Trade Plan

```
trade_plan:
  plan_id: unique identifier
  created_at: timestamp
  valid_until: expiry timestamp (entry window)
  market_regime: current regime assessment

  thesis:
    setup_type: PULLBACK | VCP | BREAKOUT | PEAD
    one_sentence: "AAPL pulled back to rising 21 EMA on declining volume
                   in a Stage 2 uptrend. Expecting bounce to prior highs."
    supporting_evidence:
      - Weekly uptrend with ordered EMA stack
      - Daily RSI at 42 (pulled back, not broken)
      - Volume 40% below average on pullback days
      - Relative strength vs SPY positive over 3 months
      - No negative catalysts, next earnings 45 days out
    invalidation:
      - Close below $174 (50 SMA and prior swing low)
      - Volume spike > 2× average on a down day
      - Market regime shifts to RISK_OFF

  entry:
    symbol: AAPL
    side: BUY
    quantity: 41
    order_type: LIMIT
    limit_price: 180.00
    time_in_force: DAY
    entry_window: 2 trading days

  protective_exits:
    stop_loss:
      order_type: STOP
      stop_price: 174.00
      quantity: 41
      time_in_force: GTC
      stop_reasoning: "Below 50 SMA and prior swing low. Setup invalid if broken."
    take_profit:
      order_type: LIMIT
      limit_price: 196.00
      quantity: 41
      time_in_force: GTC
      target_reasoning: "Prior swing high at $195.50, rounded to $196."

  risk_metrics:
    risk_per_share: 6.00
    total_risk: 246.00
    risk_pct_of_equity: 0.98%
    position_value: 7380.00
    position_pct_of_equity: 29.5%
    risk_reward_ratio: 2.67
    expected_holding_days: 5-10

  time_stop:
    exit_after_days: 10
    exit_if_not_profitable_by: specific date

  portfolio_impact:
    current_positions: 2
    positions_after: 3
    portfolio_heat_before: 1.8%
    portfolio_heat_after: 2.8%
    sector_exposure: Technology (this would be 2nd tech position)
    correlation_note: "MSFT also held — both large-cap tech. Combined
                       sector exposure at 45% of equity."

  approval_required:
    entry_order: YES — requires human approval before submission
    protective_exits: Pre-authorized — submit automatically after fill
    modifications: Any change to stop, target, or size requires re-approval

  data_sources:
    price_data: trading system, observed at [timestamp]
    technicals: momentum-mcp analyze_technicals
    catalyst_check: momentum-mcp + Equibles
    account_data: from /api/portfolio/account
```

## What This Skill Does NOT Do

- Does NOT submit orders to any broker
- Does NOT access broker credentials
- Does NOT approve its own proposals
- Does NOT switch between paper and live mode
- Does NOT modify risk parameters or policy
- Does NOT bypass any prerequisite skill's verdict

The trade plan is a PROPOSAL. It requires human review and explicit approval
before any order is submitted.

## Pitfalls

- **Premature plans**: Do not draft a plan if evaluate-setup is WAIT. Wait for
  the setup to mature, then re-evaluate and draft.
- **Stale levels**: If the plan was drafted at market close and the stock gaps
  at open, the plan may be invalid. Check that entry is still within 2% of
  current price before approving.
- **Missing protection**: NEVER draft a plan without a stop-loss. There is no
  scenario where "I'll decide the stop later" is acceptable.
- **Over-complexity**: The plan should be executable by a moderately experienced
  trader reading it cold. If it requires a paragraph of explanation to understand
  the entry, simplify it.
- **Anchoring to the plan**: Markets change. If conditions shift between drafting
  and approval, update the plan or cancel it. Don't force a stale plan.

## Persistence / Writeback

After drafting the trade plan, persist it as a proposal to the web dashboard.
This makes it visible in the Proposals view and available for human approval.

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/proposals`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

The proposal body MUST include the enriched fields from `multi-perspective-analysis`.
These fields populate the AnalysisPanel UI on the Proposals page, giving the
human reviewer full context for the approve/reject decision.

```json
{
  "symbol": "AAPL",
  "side": "BUY",
  "setupType": "PULLBACK | VCP | BREAKOUT | PEAD",
  "entryPrice": 180.00,
  "stopPrice": 174.00,
  "targetPrice": 196.00,
  "quantity": 41,
  "rationale": "One-paragraph thesis with supporting evidence",
  "catalyst": "Catalyst if applicable",
  "confidence": 0.75,
  "timeHorizon": "5-10 trading days",
  "convictionRating": "STRONG_BUY | BUY",
  "bullCase": "Refined bull case after 2 rounds of debate (3-4 sentences with specific evidence from Phase 3 bullCaseFinal)",
  "bearCase": "Refined bear case after 2 rounds of debate (3-4 sentences with specific evidence from Phase 3 bearCaseFinal)",
  "debateSummary": "Research synthesis from Phase 3 -- which arguments decided it, 3-4 sentences",
  "riskAssessment": {
    "aggressive": {
      "recommendation": "PROCEED",
      "reasoning": "2-3 sentences from Phase 4",
      "confidence": "HIGH"
    },
    "conservative": {
      "recommendation": "REDUCE_SIZE",
      "reasoning": "2-3 sentences from Phase 4",
      "confidence": "MEDIUM"
    },
    "neutral": {
      "recommendation": "PROCEED",
      "reasoning": "2-3 sentences from Phase 4",
      "confidence": "MEDIUM"
    },
    "consensus": "Two of three recommend proceeding..."
  },
  "analystReports": {
    "technical": {
      "summary": "2-3 sentence technical assessment from Phase 1.1",
      "signals": [{"signal": "...", "direction": "bullish"}],
      "score": 8
    },
    "fundamental": {
      "summary": "2-3 sentence fundamental assessment from Phase 1.2",
      "signals": [{"signal": "...", "direction": "bullish"}],
      "score": 7
    },
    "sentiment": {
      "summary": "2-3 sentence sentiment assessment from Phase 1.3",
      "signals": [{"signal": "...", "direction": "bearish"}],
      "score": 6
    },
    "news": {
      "summary": "2-3 sentence news assessment from Phase 1.4",
      "signals": [{"signal": "...", "direction": "bullish"}],
      "score": 6
    }
  },
  "instrumentIdentity": {
    "companyName": "Apple Inc.",
    "sector": "Technology",
    "industry": "Consumer Electronics",
    "exchange": "NASDAQ",
    "marketCap": 3400000000000
  },
  "portfolioContextAtPlan": {
    "equity": 125000,
    "cash": 42000,
    "positions": [{"symbol": "NVDA", "quantity": 120, "avgPrice": 150.00}]
  },
  "pastLessonsUsed": [
    {
      "symbol": "AAPL",
      "setupType": "VCP",
      "rMultiple": 2.67,
      "thesisOutcome": "CONFIRMED",
      "lesson": "VCPs with 3+ contractions have high completion rates",
      "tradeDate": "2026-09-25"
    }
  ],
  "analysisMetadata": {
    "skillVersion": "0.3.0",
    "dataSourcesUsed": ["momentum-mcp"],
    "analysisDate": "2026-10-15",
    "debateRounds": 2,
    "riskDebateRounds": 2
  }
}
```

All enrichment fields come directly from the `multi-perspective-analysis`
Phase 6 output. Do not invent or summarize them -- copy the structured data
as produced by that skill.

The web app's risk gate will evaluate the proposal and return ALLOW or BLOCK.
If ALLOW, the proposal enters the approval queue for human review.

Also create an alert to notify the user:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/alerts`
```json
{
  "severity": "INFO",
  "category": "TRADE",
  "title": "New Proposal: BUY SYMBOL",
  "message": "Trade proposal for SYMBOL: entry $X, stop $Y, target $Z. R:R X:1. Awaiting approval.",
  "symbol": "TICKER",
  "actionLabel": "Review Proposal",
  "actionHref": "/proposals"
}
```

In **bot mode** (PAPER_AUTO_APPROVE=true and TRADING_MODE=PAPER), after
creating the proposal with status ALLOW, also approve it:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/proposals/{proposalId}/approve`
```json
{
  "approvedBy": "bot-mode-auto"
}
```

**Never auto-approve in LIVE mode.** The server enforces this constraint.

## Verification

- Every field in the output is populated (no blanks, no TBD).
- Entry price × quantity = position value (math checks out).
- Risk per share = entry - stop (correct arithmetic).
- Total risk = risk per share × quantity.
- Risk percentage of equity is within policy limits.
- Position value is within concentration limits.
- Stop is at a structural level identified in evaluate-setup.
- Target produces R:R ≥ 2:1.
- The plan includes a time stop.
- The plan explicitly states that approval is required.
- **Proposal was POSTed to `/api/proposals` and a 201 response received.**
- **Alert was POSTed to `/api/alerts` to notify the user.**
- **In bot mode: proposal was auto-approved (PAPER mode only).**
- **convictionRating is BUY or STRONG_BUY (from multi-perspective-analysis).**
- **analystReports contains all 4 analysts with non-empty summaries and signals.**
- **bullCase and bearCase are refined (from Phase 3, not Phase 2 raw debate).**
- **riskAssessment contains all 3 perspectives with recommendations.**
- **analysisMetadata.debateRounds = 2 and riskDebateRounds = 2.**
