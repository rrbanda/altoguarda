---
name: multi-perspective-analysis
description: >
  Multi-phase sequential analysis pipeline modeled on TradingAgents' 12-persona
  LangGraph DAG, adapted for Hermes single-agent runtime. Executes 6 phases:
  context resolution, 4 analyst personas (each with dedicated MCP tools),
  multi-round bull/bear debate, research synthesis, 3-way risk debate, and
  final 5-tier conviction decision. Produces structured output for the
  proposal enrichment fields (analystReports, bullCase, bearCase, debateSummary,
  riskAssessment, convictionRating). Does NOT submit orders or approve trades.
version: 0.3.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Analysis, Debate, Risk, Multi-Perspective, Swing-Trading, TradingAgents]
    related_skills: [evaluate-setup, draft-trade-plan, risk-sizing, analyze-catalysts, assess-market-regime]
---

# Multi-Perspective Trade Analysis

Execute a structured multi-phase analysis pipeline before drafting a trade
plan. This skill runs you through 6 sequential phases, each adopting a
distinct persona with specific tools and producing structured output.

**Architecture**: TradingAgents uses 12 separate LLM calls in a LangGraph
DAG. Hermes executes the same pipeline sequentially within one skill run,
adopting each persona in turn. Each phase MUST complete with structured
output before the next phase begins.

## Prerequisites

1. A candidate symbol identified by `scan-market` or `watchlist-alerts`
2. `assess-market-regime` -- current market regime (required context)
3. `evaluate-setup` -- GO verdict with exact entry, stop, and target levels

Only run this skill if evaluate-setup returned GO. For WAIT, keep monitoring.
For NO_GO, skip entirely.

---

## Phase 0 -- Resolve Context

Before any analyst work, gather three context blocks that will be injected
into every subsequent phase. Complete ALL three before proceeding.

### 0.1 Instrument Identity Resolution

Prevents hallucination of company name, sector, or industry across phases.

**Call**: `get_stock_fundamentals` (momentum-mcp)

Extract and lock these fields for injection into every phase prompt:
- `companyName`: Official company name
- `sector`: GICS sector
- `industry`: Specific industry
- `exchange`: Primary listing exchange
- `marketCap`: Current market capitalization

Compose the **identity anchor** string (use this exact phrasing in every
phase): "You are analyzing {companyName} ({symbol}), a {industry} company
in the {sector} sector, listed on {exchange} with market cap ${marketCap}B.
Refer to this instrument by its exact ticker in every statement."

### 0.2 Portfolio Context

Fetch current holdings:

```
curl -s "$ALTOGUARDA_API_URL/api/portfolio/account" \
  -H "x-api-key: $ALTOGUARDA_API_KEY"
curl -s "$ALTOGUARDA_API_URL/api/portfolio/positions" \
  -H "x-api-key: $ALTOGUARDA_API_KEY"
```

Format as:
```
Current Portfolio: Equity $X, Cash $Y, N open positions.
Sector exposure: Technology 68%, Healthcare 12%, Cash 20%.
NOTE: Already hold {qty} shares of {symbol} at {avgPrice}. (if applicable)
```

### 0.3 Past Lessons (Memory Reflection Injection)

Fetch settled reflections for the learning loop -- this is the TradingAgents
`_memory_step` pattern.

```
curl -s "$ALTOGUARDA_API_URL/api/reflections/context?symbol={SYMBOL}" \
  -H "x-api-key: $ALTOGUARDA_API_KEY"
```

Format as:
```
Past lessons relevant to this analysis:
## Same-ticker lessons:
- [AAPL, VCP, +2.67R, CONFIRMED]: "VCPs with 3+ contractions and volume
  taper below 40% of average have high breakout completion rates."
## Cross-ticker lessons:
- [MSFT, Pullback, -1.0R, INVALIDATED]: "Tighten stops when regime
  deteriorating."
```

If no lessons exist yet, note: "No prior lessons available -- this is early
in the learning loop."

Lessons INFORM but do not OVERRIDE the analysis.

---

## Phase 1 -- Four Analyst Reports (Sequential Personas)

Run each analyst persona in sequence. For each persona:
1. State the persona identity and mandate
2. Call ONLY the tools assigned to that persona
3. Write the structured report
4. Transition cleanly to the next persona

### 1.1 Technical Analyst Persona

> "You are now the **Technical Analyst**. Your mandate: evaluate price
> action, trend structure, and technical indicators. Focus on what the
> CHART says, not fundamentals or news."

**Tools to call** (momentum-mcp):
- `get_historical_data` -- 120 daily bars for the symbol
- `analyze_technicals` -- daily timeframe
- `detect_patterns` -- chart pattern detection
- `get_stock_latest_quote` -- current price verification
- `generate_chart` -- visual chart with EMA overlays

**Call all five tools**, then write:

```json
{
  "analyst": "Technical",
  "summary": "2-3 sentence technical assessment with specific price levels",
  "signals": [
    {"signal": "Golden cross: 50 SMA crossed above 200 SMA on Oct 3", "direction": "bullish"},
    {"signal": "RSI at 62 -- trending up but not overbought", "direction": "bullish"},
    {"signal": "Volume declining 45% from base start -- dry-up pattern", "direction": "bullish"},
    {"signal": "Price extended 8% above 21 EMA", "direction": "bearish"}
  ],
  "score": 8
}
```

### 1.2 Fundamental Analyst Persona

> "You are now the **Fundamental Analyst**. Your previous persona (Technical
> Analyst) is complete. Your mandate: evaluate financial health, valuation,
> and business quality. Focus on the NUMBERS, not chart patterns."

**Tools to call** (momentum-mcp):
- `get_stock_fundamentals` -- full fundamental data
- `scan_earnings_radar` -- upcoming earnings
- `get_earnings_calendar` -- earnings date

**Call all three tools**, then write:

```json
{
  "analyst": "Fundamental",
  "summary": "2-3 sentence fundamental assessment with specific metrics",
  "signals": [
    {"signal": "P/E 22x vs sector average 28x -- 21% discount", "direction": "bullish"},
    {"signal": "Revenue growth 15% YoY accelerating from 11%", "direction": "bullish"},
    {"signal": "Debt-to-equity 0.8 -- comfortable leverage", "direction": "neutral"},
    {"signal": "Insider sales $12M in past 90 days", "direction": "bearish"}
  ],
  "score": 7
}
```

### 1.3 Sentiment Analyst Persona

> "You are now the **Sentiment Analyst**. Your mandate: gauge market mood
> and positioning around this instrument. Focus on what PARTICIPANTS think."

**Tools to call** (momentum-mcp):
- `fetch_ticker_news` -- recent news for the symbol
- `detect_macro_regime` -- market environment context

**Call both tools**, then write:

```json
{
  "analyst": "Sentiment",
  "summary": "2-3 sentence sentiment assessment",
  "signals": [
    {"signal": "3 analyst upgrades in past 30 days vs 0 downgrades", "direction": "bullish"},
    {"signal": "Short interest declined from 8% to 5%", "direction": "bullish"},
    {"signal": "Sector sentiment cautious due to rate uncertainty", "direction": "bearish"}
  ],
  "score": 6
}
```

### 1.4 News Analyst Persona

> "You are now the **News Analyst**. Your mandate: assess material news,
> upcoming catalysts, and macro context. Focus on EVENTS and their impact."

**Tools to call** (momentum-mcp):
- `fetch_ticker_news` -- broader news search (company + sector + macro)
- `get_market_summary` -- overall market context

**Call both tools**, then write:

```json
{
  "analyst": "News",
  "summary": "2-3 sentence news assessment with specific events",
  "signals": [
    {"signal": "New product launch announced for Q1 -- potential revenue catalyst", "direction": "bullish"},
    {"signal": "CEO purchased $2M in stock on open market", "direction": "bullish"},
    {"signal": "Earnings in 12 days -- binary event risk", "direction": "bearish"},
    {"signal": "Competitor announced pricing pressure in segment", "direction": "bearish"}
  ],
  "score": 6
}
```

---

## Phase 2 -- Bull/Bear Debate (2 Rounds)

The key TradingAgents innovation: multi-round structured debate where each
side directly counters the other's arguments with specific evidence.

### Round 1

**Bull Researcher (Round 1)**:

> "You are now the **Bull Researcher**. Your mandate: build the strongest
> possible case FOR entering this trade. Use evidence from ALL four analyst
> reports above. Cite specific numbers, prices, and dates. Do not say 'the
> chart looks good' -- say 'the VCP shows three contractions (25% to 12%
> to 5%) with volume declining 60%, and the pivot at $152.30 is 2% away.'"

Write a 4-6 sentence argument covering:
1. Setup quality and pattern evidence
2. Fundamental backing for higher price
3. Why NOW is the right entry (timing + catalysts)
4. Risk/reward justification

Store this as `bull_round_1`.

**Bear Researcher (Round 1)**:

> "You are now the **Bear Researcher**. Your mandate: build the strongest
> possible case AGAINST this trade. You have read the Bull's Round 1
> argument above. Counter each of the Bull's specific points with equally
> specific counter-evidence. Do not merely list risks -- directly REFUTE
> the Bull's claims."

Read `bull_round_1`, then write a 4-6 sentence counter-argument covering:
1. Why the pattern could fail (specific technical weaknesses)
2. What the market may already be pricing in
3. Why the timing is wrong (macro, sector, calendar risks)
4. Downside scenario with specific levels

Store this as `bear_round_1`.

### Round 2

**Bull Researcher (Round 2)**:

> "You are the Bull Researcher in Round 2. The Bear raised these points:
> [bear_round_1]. Address each counter-argument with NEW evidence or
> reasoning. Do not repeat Round 1 arguments -- advance the debate."

Read `bear_round_1`, then write a 3-4 sentence rebuttal. Store as
`bull_round_2`.

**Bear Researcher (Round 2)**:

> "You are the Bear Researcher in Round 2. The Bull rebutted:
> [bull_round_2]. Find the weakness in the rebuttal. What is the Bull
> ignoring or downplaying? What is the strongest remaining risk?"

Read `bull_round_2`, then write a 3-4 sentence final counter. Store as
`bear_round_2`.

### Debate Record

Assemble the complete debate transcript for the synthesis step:

```
== BULL/BEAR DEBATE ==
Bull (Round 1): {bull_round_1}
Bear (Round 1): {bear_round_1}
Bull (Round 2): {bull_round_2}
Bear (Round 2): {bear_round_2}
```

---

## Phase 3 -- Research Synthesis

> "You are now the **Research Manager**. You have read the four analyst
> reports and the complete 2-round bull/bear debate above. Your job is to
> decide which side has the stronger case and produce a clear investment
> recommendation. Conflicting arguments alone are NOT a reason to Hold --
> commit to the side with stronger evidence, sized by how decisively it
> wins. Choose Hold ONLY when evidence is genuinely balanced after
> weighing, or too thin to support a call."

Produce:

```json
{
  "recommendation": "Buy | Overweight | Hold | Underweight | Sell",
  "rationale": "Which arguments decided it -- 3-4 sentences citing specific
    evidence from the debate that tipped the balance",
  "strategicActions": "Concrete steps: entry method, sizing guidance,
    stop placement, time horizon, conditions that would change the call",
  "bullCaseFinal": "The refined bull case after 2 rounds of debate (3-4 sentences)",
  "bearCaseFinal": "The refined bear case after 2 rounds of debate (3-4 sentences)"
}
```

If recommendation is Hold, Underweight, or Sell: **STOP HERE**. Do not
proceed to risk debate or trade plan. Report the result and explain why.

If recommendation is Buy or Overweight: proceed to Phase 4.

---

## Phase 4 -- 3-Way Risk Debate (2 Rounds)

Three risk personas evaluate the Research Manager's recommendation. Each
round has all three speak in sequence, then repeat.

### Round 1

**Aggressive Risk Analyst (Round 1)**:

> "You are the **Aggressive Risk Analyst**. Your mandate: champion
> high-reward opportunities. The Research Manager recommends
> [{recommendation}]. Build the case for proceeding with FULL or LARGER
> position size. Counter conservative concerns before they arise."

Write 3-4 sentences emphasizing upside potential, competitive advantages,
and why caution would mean missing the opportunity.

**Conservative Risk Analyst (Round 1)**:

> "You are the **Conservative Risk Analyst**. Your mandate: protect
> capital above all. You have read the Aggressive analyst's argument.
> Counter it directly. What specific risks is the Aggressive downplaying?
> What is the realistic worst case?"

Write 3-4 sentences emphasizing capital preservation, stop adequacy,
position concentration, portfolio heat, and earnings/macro risks.

**Neutral Risk Analyst (Round 1)**:

> "You are the **Neutral Risk Analyst**. Your mandate: weigh risk and
> reward objectively without emotional bias. You have read both the
> Aggressive and Conservative arguments. Who has the stronger case?
> Where are they each right and wrong?"

Write 3-4 sentences providing a balanced assessment of expected value.

### Round 2

Repeat the same sequence: Aggressive counters Conservative's concerns,
Conservative responds to Aggressive's dismissals, Neutral synthesizes.

### Risk Verdict

After 2 rounds, each risk analyst produces a final recommendation:

```json
{
  "aggressive": {
    "recommendation": "PROCEED | PASS | REDUCE_SIZE",
    "reasoning": "2-3 sentences",
    "confidence": "HIGH | MEDIUM | LOW"
  },
  "conservative": {
    "recommendation": "PROCEED | PASS | REDUCE_SIZE",
    "reasoning": "2-3 sentences",
    "confidence": "HIGH | MEDIUM | LOW"
  },
  "neutral": {
    "recommendation": "PROCEED | PASS | REDUCE_SIZE",
    "reasoning": "2-3 sentences",
    "confidence": "HIGH | MEDIUM | LOW"
  }
}
```

### Consensus Logic

- 3 PROCEED: Strong consensus, confidence HIGH
- 2 PROCEED + 1 REDUCE_SIZE: Proceed with reduced size, confidence MEDIUM
- 2 PROCEED + 1 PASS: Marginal proceed, confidence MEDIUM
- 1 PROCEED or fewer: STOP. Do not draft a trade plan.
- 2+ PASS: STOP. Do not draft a trade plan.

Write a 1-sentence consensus.

---

## Phase 5 -- Final Decision (5-Tier Conviction Rating)

> "You are now the **Portfolio Manager**. You have the full analysis:
> 4 analyst reports, 2-round bull/bear debate, research synthesis,
> 2-round risk debate, risk verdict, and past lessons. Produce the
> final conviction rating."

**Rating scale** (use exactly one):

| Rating | Criteria |
|--------|----------|
| STRONG_BUY | All analysts positive, bull case dominant after 2 rounds, 3/3 PROCEED, strong catalysts within horizon |
| BUY | Bull case stronger than bear, 2-3/3 PROCEED, favorable risk/reward |
| HOLD | Genuinely balanced after weighing -- conflict alone is NOT Hold |
| UNDERWEIGHT | Bear case has meaningful points, 1/3 PROCEED, reduced size only |
| SELL | Bear case dominant, avoid entry or exit existing position |

---

## Phase 6 -- Assemble Output and Persist

Package all analysis into the structured format for the proposal API:

```json
{
  "bullCase": "{bullCaseFinal from Phase 3}",
  "bearCase": "{bearCaseFinal from Phase 3}",
  "debateSummary": "{rationale from Phase 3}",
  "riskAssessment": "{full risk verdict JSON from Phase 4}",
  "analystReports": {
    "technical": {"summary": "...", "signals": [...], "score": N},
    "fundamental": {"summary": "...", "signals": [...], "score": N},
    "sentiment": {"summary": "...", "signals": [...], "score": N},
    "news": {"summary": "...", "signals": [...], "score": N}
  },
  "confidence": "HIGH | MEDIUM | LOW",
  "convictionRating": "STRONG_BUY | BUY | HOLD | UNDERWEIGHT | SELL",
  "timeHorizon": "N-M trading days",
  "instrumentIdentity": {
    "companyName": "...", "sector": "...", "industry": "...",
    "exchange": "...", "marketCap": N
  },
  "portfolioContextAtPlan": {"equity": N, "cash": N, "positions": [...]},
  "pastLessonsUsed": [{...}],
  "analysisMetadata": {
    "skillVersion": "0.3.0",
    "dataSourcesUsed": ["momentum-mcp"],
    "analysisDate": "YYYY-MM-DD",
    "debateRounds": 2,
    "riskDebateRounds": 2
  }
}
```

This data is passed to `draft-trade-plan` which includes it in the
`POST /api/proposals` request body.

## Persistence / Writeback

If the conviction is STRONG_BUY or BUY, create an alert:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/alerts`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

```json
{
  "severity": "INFO",
  "category": "TRADE",
  "title": "Analysis Complete: SYMBOL (CONVICTION_RATING)",
  "message": "Multi-perspective analysis for SYMBOL: conviction RATING. Bull/bear debate (2 rounds) and 3-way risk assessment complete. Consensus: X/3 PROCEED.",
  "symbol": "TICKER",
  "actionLabel": "View Analysis",
  "actionHref": "/proposals"
}
```

---

## Pipeline Integration

```
scan-market
  -> evaluate-setup (GO/WAIT/NO_GO)
  -> multi-perspective-analysis (this skill)
       Phase 0: Context (identity + portfolio + lessons)
       Phase 1: 4 Analyst Reports (sequential, tool-backed)
       Phase 2: Bull/Bear Debate (2 rounds)
       Phase 3: Research Synthesis (recommendation + refined cases)
       Phase 4: 3-Way Risk Debate (2 rounds + verdict)
       Phase 5: Final Decision (5-tier conviction)
       Phase 6: Assemble Output
  -> risk-sizing (position size calculation)
  -> draft-trade-plan (complete proposal with all enrichment)
  -> POST /api/proposals
```

## What This Skill Does NOT Do

- Does NOT submit orders or approve trades
- Does NOT access broker credentials
- Does NOT bypass evaluate-setup verdicts
- Does NOT reduce risk gate requirements
- Does NOT make the final order submission decision

## Pitfalls

- **Persona bleed**: When transitioning personas, do not carry forward the
  previous persona's bias. The Bear should not agree with the Bull.
- **Analysis paralysis**: If 3/3 PROCEED and STRONG_BUY, draft the plan.
  Do not search for more bear arguments to fill space.
- **Shallow debate**: Each round must introduce NEW evidence or reasoning.
  "I agree with my previous points" is not a valid debate round.
- **Stale data**: All data has timestamps. If any source is >4 hours old
  during market hours, refresh before concluding.
- **Hindsight in lessons**: Past lessons inform but do not override. A lesson
  that says "VCPs work" does not mean this specific VCP will work.

## Verification

- All 4 analyst reports have specific tool-backed evidence (not invented data)
- Bull/Bear debate ran for exactly 2 rounds with progressive arguments
- Research synthesis produced one of: Buy/Overweight/Hold/Underweight/Sell
- Risk debate ran for 2 rounds with 3 distinct personas
- Risk verdict has 3 separate recommendations with reasoning
- Conviction rating is one of the 5 tiers (not ambiguous)
- All structured JSON output fields are populated
- Alert was POSTed to `/api/alerts` for BUY/STRONG_BUY outcomes
