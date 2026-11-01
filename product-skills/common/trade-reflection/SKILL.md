---
name: trade-reflection
description: >
  After a position closes, reflect on the trade outcome and extract lessons
  for future decisions. Inspired by TradingAgents' memory + reflection loop:
  each closed trade is compared to its original thesis, P&L is computed vs
  benchmark, and a 2-4 sentence reflection is written. Lessons are stored
  and fed into future multi-perspective-analysis for similar setups/tickers.
version: 0.2.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Memory, Reflection, Learning, Journal, Swing-Trading]
    related_skills: [end-of-day-review, trade-journal, multi-perspective-analysis]
---

# Trade Reflection

When a position closes (stop hit, target hit, time stop, or discretionary exit),
this skill produces a structured reflection that feeds the learning loop.

**This implements the TradingAgents memory pattern: decisions settled with
realized P&L → LLM writes 2-4 sentence reflection → lessons are stored and
available for future trade analysis.**

## When to Run

Trigger this skill when:
1. A position transitions to `CLOSED` status
2. During `end-of-day-review` if any positions closed that day
3. Manually, to reflect on a past trade retroactively
4. **Automated**: The settlement API creates PENDING reflections when
   positions close — you only need to write the reflection text and lesson.

## Automated Settlement Pipeline

The settlement service (`POST /api/settlement/run`) automatically:
1. Finds closed positions without settled reflections
2. Computes raw return, alpha vs SPY, R-multiple, holding days
3. Retrieves original thesis from the linked proposal
4. Creates a PENDING reflection with all computed metrics

The agent's job is then:
1. Read the PENDING reflection (`GET /api/settlement?status=PENDING`)
2. Write the 2-4 sentence reflection (Steps 5-6 below)
3. Submit the reflection text: `POST /api/settlement` with `{reflectionId, reflection, thesisOutcome, lesson}`

This means you can skip Steps 1-2 (trade facts + metrics) if the settlement
service already populated them.

## Prerequisites

- The closed position data (symbol, entry/exit prices, dates, setup type)
- The original proposal data (if available — rationale, bull/bear cases)
- Benchmark data (SPY performance over the same period)
- **OR**: A PENDING reflection from the settlement API with metrics pre-computed

## Step 1 — Gather Trade Facts

Collect from the position record and proposal:

```
symbol: AAPL
setupType: VCP
entryPrice: 180.00
exitPrice: 196.00
entryDate: 2026-09-15
exitDate: 2026-09-25
holdingDays: 8
exitReason: TARGET_HIT
quantity: 41
initialRisk: 6.00 per share (entry - stop)
rMultiple: +2.67 (raw return / initial risk per share)
```

## Step 2 — Compute Outcome Metrics

### Raw Return

```
rawReturn = (exitPrice - entryPrice) / entryPrice
```

For the example: (196 - 180) / 180 = +0.0889 = +8.89%

### Alpha vs Benchmark

Get SPY closing prices for the same date range using `get_historical_data`.

```
spyReturn = (spyExitClose - spyEntryClose) / spyEntryClose
alphaReturn = rawReturn - spyReturn
```

If SPY returned +2.1% over the same period:
alphaReturn = 0.0889 - 0.021 = +0.0679 = +6.79% alpha

### R-Multiple

```
rMultiple = (exitPrice - entryPrice) / (entryPrice - stopPrice)
```

This is the single most important metric. It measures return in units of risk.

## Step 3 — Retrieve Original Thesis

If the trade came from a proposal with multi-perspective-analysis data:

1. Read the proposal's `rationale` field → this is the original thesis
2. Read the proposal's `bullCase` and `bearCase`
3. Note the `confidence` rating at time of entry

If no proposal exists (manual trade), reconstruct the thesis from the
journal entry's `entryRationale`.

## Step 4 — Assess Thesis Outcome

Compare the original thesis to what actually happened:

| Outcome | Criteria |
|---------|----------|
| **CONFIRMED** | The stock moved in the predicted direction for the predicted reasons. Exit was at or near target. |
| **PARTIAL** | The stock moved in the predicted direction but not as far as expected, or moved for different reasons than predicted. |
| **INVALIDATED** | The thesis was wrong — the stock moved against the prediction. Stop was hit or thesis was broken. |
| **INCONCLUSIVE** | Time stop hit with small gain/loss. Can't tell if thesis was right — not enough time played out. |

## Step 5 — Write the Reflection

Write 2-4 sentences covering:

1. **What happened**: The actual price action and outcome
2. **Why it worked or didn't**: Connect the outcome to the thesis
3. **What was learned**: A specific, actionable takeaway

### Good reflection examples:

> "AAPL's VCP breakout at $152.30 hit the $166 target in 7 days (+9.0%,
> +2.67R). The 60% volume decline in the final contraction correctly predicted
> strong demand at the pivot. Lesson: VCPs with 3+ contractions and volume
> taper below 40% of average have high breakout completion rates."

> "MSFT pullback to 21 EMA was stopped out at $378 (-1.0R) after the stock
> gapped down on a sector-wide selloff following hawkish Fed commentary. The
> individual setup was valid but macro risk was underweighted — the regime
> was MODERATE but trending toward CAUTIOUS. Lesson: tighten stops or reduce
> size when regime trend is deteriorating, even if current regime is still
> acceptable."

> "NVDA breakout failed back below the pivot on day 3 (-0.5R). Volume on the
> breakout day was 1.2x average — below the 1.5x threshold but was given a
> pass due to strong RS rating. Lesson: don't compromise on breakout volume
> requirements. 1.5x minimum is not negotiable."

### Bad reflection examples (avoid these):

> "The trade worked well." — Too vague. What specifically worked?

> "I should have bought more." — Hindsight bias. You sized correctly per the rules.

> "The market is unpredictable." — Not actionable. What specific signal was missed?

## Step 6 — Extract the Lesson

Write ONE specific lesson that could improve future trades. The lesson should be:

- **Actionable**: Something the system can check or adjust
- **Specific**: References concrete levels, percentages, or conditions
- **Testable**: You could verify if this lesson was applied to the next trade

Good lessons:
- "VCPs with taper ratio below 0.5 (each contraction less than half the prior) have higher breakout rates."
- "Pullback entries within 3 days of FOMC meetings have 40% higher stop-out rate. Add FOMC dates to entry exclusion list."
- "When sector ETF is down >3% in the week before entry, reduce position size by 25% regardless of individual stock strength."

## Step 7 — Persistence / Writeback

The settlement pipeline handles two distinct flows. Use the correct one
depending on whether this reflection was triggered by the `settle-reflections`
cron (automated) or run manually.

### 7a. Automated flow (settle-reflections cron)

When the `settle-reflections` cron runs, it has already created PENDING
reflections with pre-computed metrics via `POST /api/settlement` (empty body).
Your job is to read the pending reflection and settle it:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/settlement`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

```json
{
  "reflectionId": "<id from the PENDING reflection>",
  "reflection": "AAPL's VCP breakout at $152.30 hit the $166 target in 7 days (+9.0%, +2.67R). The 60% volume decline in the final contraction correctly predicted strong demand at the pivot. The 3-contraction pattern with progressive taper matched our highest-conviction setup criteria.",
  "thesisOutcome": "CONFIRMED",
  "lesson": "VCPs with 3+ contractions and volume taper below 40% of average have high breakout completion rates."
}
```

The settlement service transitions the reflection from PENDING → SETTLED and
stores the lesson in the reflection memory for future injection.

### 7b. Manual flow (standalone reflection)

When running this skill manually (not from the cron), first trigger the
settlement scan to create the PENDING reflection, then settle it:

```bash
# Step 1: Create PENDING reflections for all unsettled closed positions
curl -s -X POST "$ALTOGUARDA_API_URL/api/settlement" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $ALTOGUARDA_API_KEY" \
  -d '{}'

# Step 2: Fetch PENDING reflections
curl -s "$ALTOGUARDA_API_URL/api/settlement" \
  -H "x-api-key: $ALTOGUARDA_API_KEY"

# Step 3: Settle each one (after writing reflection + lesson)
curl -s -X POST "$ALTOGUARDA_API_URL/api/settlement" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $ALTOGUARDA_API_KEY" \
  -d '{
    "reflectionId": "<id>",
    "reflection": "<2-4 sentence reflection>",
    "thesisOutcome": "<CONFIRMED|PARTIAL|INVALIDATED|INCONCLUSIVE>",
    "lesson": "<one specific actionable lesson>"
  }'
```

### 7c. Notification alert

After settling reflections, create an alert:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/alerts`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

```json
{
  "severity": "INFO",
  "category": "SYSTEM",
  "title": "Reflection Settled: SYMBOL (THESIS_OUTCOME)",
  "message": "Settled reflection for SYMBOL: +2.67R, thesis CONFIRMED. Lesson stored for future analysis.",
  "symbol": "TICKER"
}
```

## Step 8 — Feed Lessons Forward (Memory Loop)

Settled reflections automatically feed into `multi-perspective-analysis`
Phase 0.3 (Past Lessons Injection). The loop works as follows:

1. This skill settles a reflection → lesson is stored in the database
2. Future `multi-perspective-analysis` runs query
   `GET /api/reflections/context?symbol={SYMBOL}` in Phase 0.3
3. Same-ticker and cross-ticker lessons are injected into all debate phases
4. The injected lessons INFORM but do not OVERRIDE analysis

This creates the TradingAgents memory pattern: decisions settled with
realized P&L → LLM writes 2-4 sentence reflection → lessons are stored
and available for future trade analysis.

## What This Skill Does NOT Do

- Does NOT modify trade parameters or risk limits
- Does NOT submit orders
- Does NOT approve trades
- Does NOT change the strategy configuration
- Does NOT use reflections to override risk gate decisions

Reflections are ADVISORY. They enrich context for the agent's future analysis
but never bypass deterministic risk gates.

## Pitfalls

- **Hindsight bias**: Don't write reflections that use information unavailable
  at entry time. "I should have known the earnings would beat" is hindsight
  bias. "The pre-earnings implied volatility was 80%, suggesting high
  uncertainty that wasn't priced into my stop" is an actionable observation.
- **Outcome bias**: A +3R trade isn't necessarily a good trade if it violated
  rules. A -1R trade isn't necessarily bad if the process was followed. Evaluate
  PROCESS, not just outcome.
- **Over-fitting**: One trade doesn't make a pattern. Wait for 3+ similar
  reflections before treating a lesson as a rule change. Mark lessons as
  "observation" until confirmed by multiple trades.
- **Reflection fatigue**: Keep reflections concise (2-4 sentences). Don't
  write essays. The lesson should be extractable in under 10 seconds.
