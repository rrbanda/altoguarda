---
name: multi-perspective-analysis
description: >
  Multi-phase sequential analysis pipeline modeled on TradingAgents' 12-persona
  LangGraph DAG, adapted for Hermes single-agent runtime. Executes 6 phases:
  context resolution, 4 analyst personas (each with dedicated MCP tools),
  multi-round bull/bear debate, research synthesis, 3-way risk debate, and
  final position-aware conviction decision with data provenance and fact
  validation. Produces structured output for the proposal enrichment fields
  (analystReports, bullCase, bearCase, debateSummary, riskAssessment,
  convictionRating). Does NOT submit orders or approve trades.
version: 0.6.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Analysis, Debate, Risk, Multi-Perspective, Swing-Trading, TradingAgents]
    related_skills: [evaluate-setup, draft-trade-plan, risk-sizing, analyze-catalysts, assess-market-regime]
---

# Multi-Perspective Trade Analysis

Execute a structured multi-phase analysis pipeline that produces a
**conviction-rated research artifact**. This skill does **not** create
proposals, approve trades, or submit orders (OD-AN-01 / ADR-0001). The web
app persists the result; the human may click **Draft Plan** later.

**Architecture**: TradingAgents uses 12 separate LLM calls in a LangGraph
DAG. Hermes executes the same pipeline sequentially within one skill run,
adopting each persona in turn. Each phase MUST complete with structured
output before the next phase begins. The human trader is the portfolio
manager — not this skill.

The web app sends the context packet in the user message. Load this skill
with `skill_view` before any market tool. Do not curl the web API. Do not
use the terminal or `execute_code`. Do not POST `/api/proposals` or
`/api/alerts`. Market evidence comes from the momentum-mcp tools named in
each phase. If `get_stock_fundamentals` fails, set `convictionRating` to
REVIEW and do not invent the company name, sector, or market cap.

## Prerequisites

1. A broker-validated symbol (from **Discover Deep Analyze**, ad-hoc Analysis
   UI, or chat) — OD-AN-04 allows ad-hoc tickers in paper.
2. Prefer Discover plan context (setup / entry / stop / target) when present.
3. `evaluate-setup` GO is **optional** for paper Analysis UI runs; when chat
   runs this skill alone, still prefer GO before spending a full committee pass.
4. Regime context helps but is not a hard gate here (web may pass it).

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

Read the position category and portfolio sections from the user message.
Headings are `## Position category` and `## Portfolio context`. An older
message may say `## Position Context` and may omit the portfolio section.
Do not curl `/api/portfolio/account` or `/api/portfolio/positions`. Do not
use the terminal. If equity, cash, or the open book is absent, say it was
not provided.

The packet includes equity, cash, and open positions when the web app could
read them. If a figure says it was not provided, store "not provided" in
`portfolioContextAtPlan`. Do not invent equity, cash, or a share count.

`## Position category` is authoritative:

- NEW OPPORTUNITY means the account does not hold this symbol. Use only
  STRONG_BUY, BUY, WAIT, AVOID_NEW_LONG, or SHORT_CANDIDATE, plus
  UNDERWEIGHT or REVIEW.
- EXISTING POSITION means the account holds this symbol. The packet includes
  quantity, average entry, stop, and target when those fields exist. Use
  only HOLD, REVIEW_EXISTING, or SELL, plus UNDERWEIGHT or REVIEW.

### 0.3 Past Lessons (Memory Reflection Injection)

Read past lessons from the user message. The heading is `## Past trade
lessons`. An older message may say `## Past Trade Lessons`. Do not curl
`/api/reflections/context`. If the section is missing or says no lessons
are available, note that this is early in the learning loop.

Lessons INFORM but do not OVERRIDE the analysis. Copy the lessons you
actually used into `pastLessonsUsed`.

### 0.4 Server regime snapshot

Read `## Server regime snapshot` from the user message. That snapshot is the
web app's quote heuristic. It is not the skill's RISK_ON / MODERATE /
CAUTIOUS / OFF label, and it is not a trade signal by itself. Analyst
personas still use their momentum-mcp tools for market evidence.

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
  "score": 8,
  "data_sources": ["get_historical_data", "analyze_technicals", "detect_patterns", "get_stock_latest_quote", "generate_chart"],
  "data_timestamp": "2024-11-05T15:32:00Z",
  "scoring_method": "Weighted average of trend (40%), momentum (30%), volume (20%), price structure (10%)"
}
```

Every numerical claim must trace to a specific MCP tool call result. Do not
invent or approximate market data. If a data source is unavailable, state
'data unavailable' rather than estimating. When reporting a percentage
decline, include the baseline date, baseline price, and current price.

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
  "score": 7,
  "data_sources": ["get_stock_fundamentals", "scan_earnings_radar", "get_earnings_calendar"],
  "data_timestamp": "2024-11-05T15:33:00Z",
  "scoring_method": "Weighted: valuation vs peers (30%), growth trend (30%), balance sheet (20%), insider activity (20%)"
}
```

**Fact validation rules** (mandatory for Fundamental Analyst):
- Financial numbers MUST reconcile with dated SEC filings (10-K, 10-Q).
  State the filing date and reporting period for every metric cited.
- Distinguish GAAP vs non-GAAP/adjusted figures explicitly. If the company
  reported a GAAP profit, do not say it "lacks profitability."
- Always check `get_earnings_calendar` and include the next earnings date.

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
  "score": 6,
  "data_sources": ["fetch_ticker_news", "detect_macro_regime"],
  "data_timestamp": "2024-11-05T15:34:00Z",
  "scoring_method": "Weighted: analyst consensus (40%), short interest trend (30%), macro sentiment (30%)"
}
```

**Macro regime precision**: distinguish economic regime (deflationary /
inflationary / neutral) from market sentiment (risk-on / risk-off). A stock
selloff is risk-off, not necessarily deflationary.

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
  "score": 6,
  "data_sources": ["fetch_ticker_news", "get_market_summary"],
  "data_timestamp": "2024-11-05T15:35:00Z",
  "scoring_method": "Weighted: material catalysts (40%), news sentiment balance (30%), macro context (30%)"
}
```

**Deduplication**: do not count the same event under multiple categories.
Each news item should appear in exactly one signal entry.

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

## Phase 5 -- Final Decision (Position-Aware Conviction Rating)

> "You are now the **Conviction Officer** (advisory only). You have the full
> analysis. Produce the conviction rating. You do **not** approve capital or
> submit orders — the human trader is the portfolio manager."

The verdict MUST be position-aware. The web orchestrator tells you whether
the user has an existing position. Choose ONLY from the appropriate category.

**NEW OPPORTUNITY (no existing position):**

| Rating | Criteria |
|--------|----------|
| STRONG_BUY | All analysts positive, bull case dominant after 2 rounds, 3/3 PROCEED, strong catalysts within horizon |
| BUY | Bull case stronger than bear, 2-3/3 PROCEED, favorable risk/reward |
| WAIT | Setup not ready — monitor for conditions before entry. Do NOT use HOLD for new opportunities. |
| AVOID_NEW_LONG | Bearish assessment — do not initiate a long position |
| SHORT_CANDIDATE | Bearish setup with validated short entry (advanced, requires complete risk plan) |

**EXISTING POSITION (user holds shares):**

| Rating | Criteria |
|--------|----------|
| HOLD | Maintain current position, thesis intact |
| REVIEW_EXISTING | Position needs urgent review — thesis deteriorating, stop at risk |
| SELL | Exit existing position. Requires completed risk panel (consensus present). |

**EITHER CONTEXT:**

| Rating | Criteria |
|--------|----------|
| UNDERWEIGHT | Bear case has meaningful points, 1/3 PROCEED, reduce exposure |
| REVIEW | Incomplete evidence / tool failures — do **not** fake HOLD |

**Rules:**
- NEVER use SELL or HOLD for a new opportunity with no existing position.
- NEVER use AVOID_NEW_LONG or WAIT for an existing position review.
- A bearish discovery score is not an automatic SELL instruction for an existing
  position — require independent exit-risk assessment based on position size,
  entry price, horizon, and existing stops.

---

### Risk Plan Requirements

The risk section MUST include an executable trade plan or explicitly state
"Not established":

- `entryPrice`: exact level, or `null` with rationale "Not established — no
  valid setup"
- `stopPrice`: exact level with the technical basis (e.g. "below 20-day low
  at $X"), or `null`
- `targetPrice`: exact level with the resistance/objective it targets, or `null`
- `positionSizing`: "calculate as (account_risk% × equity) / (entry - stop) =
  shares", or "Not calculated until entry exists"
- `riskRewardRatio`: computed from the above numbers, or `null`
- `nextEarningsDate`: always check `get_earnings_calendar` and include the date

If recommending WAIT or HOLD, entry/stop/target should be `null` with
`conditions_to_monitor` explaining what would change the verdict.

---

## Phase 6 -- Assemble Output (no proposal writeback)

End with a single fenced ```json``` block for the web orchestrator to persist
(OD-AN-03). **Do not** `POST /api/proposals`. **Do not** place orders.

```json
{
  "bullCase": "{bullCaseFinal from Phase 3}",
  "bearCase": "{bearCaseFinal from Phase 3}",
  "debateSummary": "{rationale from Phase 3}",
  "riskAssessment": "{full risk verdict JSON from Phase 4}",
  "analystReports": {
    "technical": {"summary": "...", "signals": [...], "score": N, "data_sources": [...], "data_timestamp": "...", "scoring_method": "..."},
    "fundamental": {"summary": "...", "signals": [...], "score": N, "data_sources": [...], "data_timestamp": "...", "scoring_method": "..."},
    "sentiment": {"summary": "...", "signals": [...], "score": N, "data_sources": [...], "data_timestamp": "...", "scoring_method": "..."},
    "news": {"summary": "...", "signals": [...], "score": N, "data_sources": [...], "data_timestamp": "...", "scoring_method": "..."}
  },
  "confidence": "HIGH | MEDIUM | LOW",
  "convictionRating": "STRONG_BUY | BUY | WAIT | AVOID_NEW_LONG | SHORT_CANDIDATE | HOLD | REVIEW_EXISTING | SELL | UNDERWEIGHT | REVIEW",
  "timeHorizon": "N-M trading days",
  "entryPrice": 0,
  "stopPrice": 0,
  "targetPrice": 0,
  "positionSizing": "description or null",
  "nextEarningsDate": "YYYY-MM-DD or null",
  "conditions_to_monitor": "what would change the verdict (required for WAIT/HOLD) or null",
  "setupType": "VCP | PULLBACK | BREAKOUT | SEPA",
  "instrumentIdentity": {
    "companyName": "...", "sector": "...", "industry": "...",
    "exchange": "...", "marketCap": N
  },
  "portfolioContextAtPlan": {"equity": N, "cash": N, "positions": [...]},
  "pastLessonsUsed": [{...}],
  "analysisMetadata": {
    "skillVersion": "0.6.0",
    "dataSourcesUsed": ["momentum-mcp"],
    "analysisDate": "YYYY-MM-DD",
    "debateRounds": 2,
    "riskDebateRounds": 2
  }
}
```

Omit `entryPrice` / `stopPrice` / `targetPrice` when you cannot state absolute
levels (never invent). Prefer Discover-provided levels when present. The web app persists this
JSON from the fence. Do not POST an alert.

---

## Pipeline Integration

```
Discover Deep Analyze OR Analysis UI (ad-hoc ticker)
  -> POST /api/analysis/trigger (web)
  -> multi-perspective-analysis (this skill)
       Phase 0–6 → JSON artifact
  -> web persists analysis_runs (OD-AN-03)
  -> human Draft Plan (optional, BUY/STRONG_BUY only) → POST proposal (OD-AN-01)
  -> risk gate → human approval → execution gateway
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
- **Analysis paralysis**: If the risk panel is 3/3 PROCEED and the conviction
  is STRONG_BUY, put that rating and the tool-backed levels in the JSON.
  Do not hunt for extra bearish arguments to fill space, and do not create
  a proposal.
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
- Conviction rating is one of the position-aware verdicts in Phase 5, or
  REVIEW when evidence is incomplete
- The reply ends with one json fence and does not call curl, the terminal,
  or an order endpoint
