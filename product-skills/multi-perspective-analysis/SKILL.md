---
name: multi-perspective-analysis
description: >
  Run a structured multi-perspective analysis on a trade candidate before
  committing to a proposal. Inspired by the TradingAgents research pipeline:
  parallel analyst reports → bull/bear debate → 3-way risk assessment →
  structured proposal with confidence rating. This skill produces enriched
  proposal data that populates the AnalysisPanel UI on the Proposals page.
  It does NOT submit orders or approve trades.
version: 0.2.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Analysis, Debate, Risk, Multi-Perspective, Swing-Trading]
    related_skills: [evaluate-setup, draft-trade-plan, risk-sizing, analyze-catalysts, assess-market-regime]
---

# Multi-Perspective Trade Analysis

Before drafting a trade plan, run this analysis to examine the candidate from
multiple angles. The output enriches proposals with structured bull/bear cases,
analyst reports, and a 3-way risk assessment — giving the human reviewer far
more context for the approve/reject decision.

**This skill implements patterns from the TradingAgents framework (bull/bear
debate + aggressive/conservative/neutral risk debate).**

## Prerequisites

1. A candidate symbol identified by `scan-market` or `watchlist-alerts`
2. `assess-market-regime` — current market regime (required context)
3. `evaluate-setup` — GO or WAIT verdict with levels

Only run this skill if evaluate-setup returned GO. For WAIT, keep monitoring.
For NO_GO, skip entirely.

## Step 0 — Resolve Context (before analysis begins)

### 0.1 Instrument Identity Resolution

Before any analyst work, deterministically resolve the instrument's identity.
This prevents hallucination of company name, sector, or industry.

**Call**: `get_stock_fundamentals` (momentum-mcp)

Extract and lock:
- **companyName**: Official company name
- **sector**: GICS sector
- **industry**: Specific industry
- **exchange**: Primary listing exchange
- **marketCap**: Current market capitalization

Inject this into EVERY subsequent step: "You are analyzing {companyName}
({symbol}), a {industry} company in the {sector} sector, listed on {exchange}
with market cap ${marketCap}B."

### 0.2 Portfolio Context Injection

Fetch current holdings from `GET /api/account` and `GET /api/positions`.

Format for injection into risk assessment and trader steps:

```
Current Portfolio:
- Equity: $125,000
- Cash Available: $42,000
- Open Positions (3): NVDA 120 shares at $150, AAPL 80 shares at $180, MSFT 50 shares at $410
- Sector Exposure: Technology 68%, Healthcare 12%, Cash 20%
```

If the candidate ticker is already held, prominently note: "NOTE: You already
hold {qty} shares of {symbol} at {avgPrice}. Consider existing exposure."

### 0.3 Past Lessons Injection

Query `GET /api/reflections/context?symbol={SYMBOL}` to retrieve:
- Up to 5 same-ticker lessons (most recent settled reflections)
- Up to 3 cross-ticker lessons (recent lessons from other tickers)

Format for injection into the debate and portfolio manager steps:

```
Past lessons relevant to this analysis:
## Same-ticker lessons:
- [AAPL, VCP, +2.67R, CONFIRMED]: "VCPs with 3+ contractions and volume
  taper below 40% of average have high breakout completion rates."

## Recent cross-ticker lessons:
- [MSFT, Pullback, -1.0R, INVALIDATED]: "Tighten stops when regime trend
  is deteriorating."
- [GOOGL, Breakout, +1.5R, PARTIAL]: "Breakouts from flat bases have higher
  follow-through when accompanied by sector rotation inflows."
```

These lessons INFORM but do not OVERRIDE the analysis. They add context the
human reviewer can weigh.

## Step 1 — Parallel Analyst Reports

Run FOUR analysis perspectives simultaneously using momentum-mcp tools.
Each produces a structured report.

### 1.1 Technical Analyst

**Tools**: `get_historical_data`, `analyze_technicals`, `detect_patterns`

Produce:
- **Summary**: 2-3 sentence technical assessment
- **Signals**: List of bullish/bearish technical signals (e.g., "Golden cross on daily", "RSI divergence forming")
- **Score**: Technical score 1-10

Focus on: trend structure, moving average alignment, RSI/MACD positioning,
volume patterns, chart patterns, support/resistance levels.

### 1.2 Fundamental Analyst

**Tools**: `get_stock_fundamentals` (momentum-mcp), plus web search if needed

Produce:
- **Summary**: 2-3 sentence fundamental assessment
- **Signals**: Key fundamental factors (e.g., "P/E below sector average", "Revenue growth accelerating")
- **Score**: Fundamental score 1-10

Focus on: earnings growth, revenue trends, margins, valuation vs peers,
institutional ownership changes, insider activity.

### 1.3 Sentiment Analyst

**Tools**: `fetch_ticker_news` (momentum-mcp), `detect_macro_regime`

Produce:
- **Summary**: 2-3 sentence sentiment assessment
- **Signals**: Sentiment indicators (e.g., "Analyst upgrades outnumber downgrades 3:1", "Social media sentiment positive")
- **Score**: Sentiment score 1-10

Focus on: analyst ratings changes, news flow, social sentiment, short interest,
options flow if available.

### 1.4 News Analyst

**Tools**: `fetch_ticker_news` (momentum-mcp)

Produce:
- **Summary**: 2-3 sentence news assessment
- **Signals**: Key news items (e.g., "New product launch announced", "CEO bought $2M in stock")
- **Score**: News score 1-10

Focus on: recent material news, upcoming catalysts, sector themes, macro impacts.

### Output format for each analyst

```json
{
  "summary": "String: 2-3 sentence assessment",
  "signals": ["Signal 1", "Signal 2", "Signal 3"],
  "score": "String: '7/10' format"
}
```

## Step 2 — Bull/Bear Debate

After collecting analyst reports, construct two opposing arguments.

### 2.1 Bull Case

Write a compelling argument FOR entering this trade. Use evidence from ALL
analyst reports. Structure:

1. **Setup quality**: Why the pattern is strong
2. **Fundamental backing**: Why the company deserves a higher price
3. **Timing**: Why NOW is the right entry point
4. **Catalysts**: What will drive the move
5. **Risk/reward**: Why the payoff justifies the risk

Write as a 3-4 sentence paragraph. Be specific — cite price levels, percentages,
and dates. Not "the chart looks good" but "the VCP shows three contractions
(25% → 12% → 5%) with volume declining 60% from the base start, and the
pivot at $152.30 is within 2% of current price."

### 2.2 Bear Case

Write a compelling argument AGAINST entering this trade. Use evidence from
ALL analyst reports. Structure:

1. **Setup risks**: What could fail about the pattern
2. **Fundamental concerns**: What the market might be pricing in already
3. **Timing risks**: Why this might be the wrong moment
4. **Counter-catalysts**: What could go wrong
5. **Downside scenario**: What happens if the thesis is wrong

Write as a 3-4 sentence paragraph. Be equally specific. Not "it could go down"
but "the weekly RSI at 72 suggests overbought conditions, sector rotation out
of tech began last week with XLK down 2.3%, and the next earnings report in
12 days creates a binary risk the trade plan doesn't price."

### 2.3 Debate Summary (Research Synthesis)

As a neutral "research manager", synthesize the bull and bear cases:

1. Which side has stronger evidence?
2. Are the bear case risks manageable or deal-breaking?
3. What would change your assessment?
4. What is the base case outcome?

Write as a 2-3 sentence synthesis. This is the executive summary that the
human approver reads first.

## Step 3 — 3-Way Risk Assessment

Three risk perspectives evaluate the proposal independently.

### 3.1 Aggressive Perspective

- **Mandate**: Champion high-reward opportunities
- **Bias**: Finds reasons to proceed; counters conservative concerns
- **Assessment**: Would this trade produce outsized returns if the bull case plays out?
- **Output format**:
  ```json
  {
    "perspective": "Aggressive",
    "recommendation": "PROCEED" | "PASS" | "REDUCE_SIZE",
    "reasoning": "2-3 sentences explaining the aggressive view",
    "confidence": "HIGH" | "MEDIUM" | "LOW"
  }
  ```

### 3.2 Conservative Perspective

- **Mandate**: Protect capital above all
- **Bias**: Finds reasons for caution; prioritizes preservation
- **Assessment**: What's the realistic downside? Is the stop adequate?
- **Output format**:
  ```json
  {
    "perspective": "Conservative",
    "recommendation": "PROCEED" | "PASS" | "REDUCE_SIZE",
    "reasoning": "2-3 sentences explaining the conservative view",
    "confidence": "HIGH" | "MEDIUM" | "LOW"
  }
  ```

### 3.3 Neutral Perspective

- **Mandate**: Balance risk and reward objectively
- **Bias**: Weighs both sides without emotional attachment
- **Assessment**: On balance, does the expected value justify the capital allocation?
- **Output format**:
  ```json
  {
    "perspective": "Neutral",
    "recommendation": "PROCEED" | "PASS" | "REDUCE_SIZE",
    "reasoning": "2-3 sentences explaining the balanced view",
    "confidence": "HIGH" | "MEDIUM" | "LOW"
  }
  ```

### 3.4 Consensus

Count recommendations:
- **3 PROCEED**: Strong consensus to trade → `confidence: "HIGH"`
- **2 PROCEED, 1 REDUCE_SIZE**: Proceed with reduced size → `confidence: "MEDIUM"`
- **2 PROCEED, 1 PASS**: Marginal — proceed with strict risk limits → `confidence: "MEDIUM"`
- **1 PROCEED or fewer**: Skip this trade → `confidence: "LOW"`, do NOT draft a plan
- **Any 2+ PASS**: Do NOT draft a plan

Write a 1-sentence consensus: "Two of three risk perspectives recommend
proceeding; the conservative view suggests reducing position size by 25%
due to elevated sector concentration."

## Step 4 — Confidence Rating

Based on the full analysis, assign an overall confidence:

| Level | Criteria |
|-------|----------|
| HIGH | Technical + fundamental aligned, bull case dominates, 3/3 PROCEED |
| MEDIUM | Mixed signals but positive expected value, 2/3 PROCEED |
| LOW | Bear case has merit, ≤1/3 PROCEED, skip or reduce aggressively |

## Step 4.5 — 5-Tier Conviction Rating

In addition to the confidence level, assign a conviction rating using the
TradingAgents 5-tier scale. This rating captures your overall investment
view — separate from the binary risk gate (ALLOW/BLOCK) which is deterministic.

| Rating | Criteria |
|--------|----------|
| **STRONG_BUY** | Overwhelming evidence. All analysts positive, bull case dominant, 3/3 PROCEED, strong catalysts within horizon. Highest conviction. |
| **BUY** | Positive evidence. Bull case stronger than bear, 2-3/3 PROCEED, favorable risk/reward. Standard conviction. |
| **HOLD** | Mixed evidence. Neither side clearly dominates. Only assign HOLD if genuinely balanced — "conflict alone is not Hold; commit to the stronger side." |
| **UNDERWEIGHT** | Bear case has meaningful points. 1/3 PROCEED or marginal evidence. Would only trade with reduced size. |
| **SELL** | Bear case dominant. Fundamental or technical deterioration. Actively avoid or exit existing position. |

**Important**: Do NOT default to HOLD. If the analysis is genuinely split,
reread the bull and bear cases and decide which evidence is more compelling.
The 5-tier scale exists to force nuance beyond binary yes/no.

## Step 5 — Assemble Enriched Proposal Data

Package all analysis into the structured format that the web API accepts:

```json
{
  "bullCase": "3-4 sentence bull argument with specific evidence",
  "bearCase": "3-4 sentence bear argument with specific evidence",
  "debateSummary": "2-3 sentence research synthesis",
  "riskAssessment": {
    "aggressive": {
      "perspective": "Aggressive",
      "recommendation": "PROCEED",
      "reasoning": "...",
      "confidence": "HIGH"
    },
    "conservative": {
      "perspective": "Conservative",
      "recommendation": "REDUCE_SIZE",
      "reasoning": "...",
      "confidence": "MEDIUM"
    },
    "neutral": {
      "perspective": "Neutral",
      "recommendation": "PROCEED",
      "reasoning": "...",
      "confidence": "MEDIUM"
    },
    "consensus": "Two of three recommend proceeding..."
  },
  "analystReports": {
    "technical": {
      "summary": "...",
      "signals": ["...", "..."],
      "score": "8/10"
    },
    "fundamental": {
      "summary": "...",
      "signals": ["...", "..."],
      "score": "7/10"
    },
    "sentiment": {
      "summary": "...",
      "signals": ["...", "..."],
      "score": "6/10"
    },
    "news": {
      "summary": "...",
      "signals": ["...", "..."],
      "score": "7/10"
    }
  },
  "confidence": "HIGH",
  "timeHorizon": "5-10 days",
  "convictionRating": "BUY",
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
    "positions": [
      {"symbol": "NVDA", "quantity": 120, "avgPrice": 150.00}
    ]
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
    "skillVersion": "0.2.0",
    "dataSourcesUsed": ["momentum-mcp", "news"],
    "analysisDate": "2026-10-15"
  }
}
```

Pass this data alongside the standard proposal fields (symbol, side, entry,
stop, target, quantity, rationale, catalyst) when calling `POST /api/proposals`.

## Pipeline Integration

The full analysis pipeline for a trade candidate is:

```
scan-market
  → evaluate-setup (GO/WAIT/NO_GO)
  → multi-perspective-analysis (this skill)
    → Parallel: technical + fundamental + sentiment + news analysts
    → Bull/Bear debate
    → 3-Way risk assessment
    → Confidence rating
  → risk-sizing (position size)
  → draft-trade-plan (complete proposal)
  → POST /api/proposals (submit for human approval)
```

## What This Skill Does NOT Do

- Does NOT submit orders
- Does NOT approve trades
- Does NOT access broker credentials
- Does NOT bypass evaluate-setup verdicts
- Does NOT reduce risk gate requirements

The analysis enriches the proposal with context. The risk gate still runs
independently on the server when the proposal is created.

## Pitfalls

- **Analysis paralysis**: The debate should inform decisions, not prevent them.
  If the bull case clearly dominates and 3/3 risk perspectives say PROCEED,
  draft the plan. Don't search for more bear arguments to fill space.
- **Balanced ≠ neutral**: A balanced analysis can still conclude "strong buy."
  The point is that both sides were examined, not that every analysis is 50/50.
- **Stale data**: All analyst data has a timestamp. If any data source is >4
  hours old during market hours, refresh before concluding.
- **Overconfidence in consensus**: 3/3 PROCEED doesn't mean the trade will work.
  It means the available evidence supports it. Always respect stop levels.
