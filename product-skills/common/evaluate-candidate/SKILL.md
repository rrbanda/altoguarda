---
name: evaluate-candidate
description: >
  Enrich a single SEPA-prequalified Discover candidate. The web orchestrator
  already computed SEPA, base score, RS, volume, and a deterministic pivot.
  This skill adds qualitative research via momentum-mcp and returns explanation
  plus setup geometry. Called once per stock by the web scan — never as a bulk scan.
version: 2.0.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Screening, Swing-Trading, Single-Stock, Discover, Enrichment]
    related_skills: [assess-market-regime, evaluate-setup, analyze-catalysts, draft-trade-plan]
---

# Evaluate Candidate (Discover Job 1 — Enrichment)

Enrich ONE stock that the web Discover pipeline has already marked SEPA-qualified.
Return a structured JSON enrichment object. Do **not** re-run or override the
deterministic SEPA 8-point template or base score math.

## Ownership

| Layer | Owner | Responsibility |
|-------|--------|----------------|
| Universe, bars, SEPA, base score, pipeline stage | Web orchestrator | Deterministic, reproducible |
| TV consensus, fundamentals narrative, setup label, explanation | This skill (agent) | Qualitative only |
| Trade execution | Never this skill | Human-approved gateway only |

## Important

- Analyze only the ONE stock in the user message.
- The user message includes **pre-computed** fields — treat them as ground truth for SEPA/base/RS/volume/pivot unless tools prove a catalyst conflict (then note it in `riskNote` / `explanation`, do not invent a new SEPA score).
- Return ONLY a JSON object — no markdown fences, no preamble.
- Be thorough but fast — target ≤45 seconds. If a tool fails, continue with available data.
- Never authorize or submit orders.

## Input (from orchestrator)

The user message includes fields such as:

```text
symbol, sepaPassCount, sepaCriteriaSummary, baseScore, relativeStrength,
volumeSignal, price, sma50, sma200, pivotPrice, distanceToPivotPct, regime
```

## Step 1 — Gather qualitative data

Call these momentum-mcp tools. If one fails, continue.

### 1a. TradingView consensus
`get_tv_analysis` with symbol and interval `1d`.
Extract recommendation and MA/oscillator bias → map to TV points (0–30) for the
orchestrator’s composite score (STRONG_BUY=30, BUY=22, NEUTRAL=10, else 0).

### 1b. Fundamentals
`get_fundamentals` with the symbol.
Extract: company name, sector, EPS growth, revenue growth, next earnings date
(days until earnings).

### 1c. Optional history (only if TV is not SELL/STRONG_SELL)
`get_historical_data` timeframe `1Day`, limit 60 — refine setup type and entry/stop/target.
Do **not** recompute SEPA pass/fail.

## Step 2 — Classify setup type

Using price action + tools (do not contradict a strong SEPA uptrend without evidence):

- **VCP** — tight consolidations near highs, declining volume contractions
- **PULLBACK** — uptrend pulling back toward 21 EMA / 50 SMA
- **BREAKOUT** — clearing defined resistance on rising volume
- **RS_LEADER** — clear outperformance vs SPY in an intact uptrend
- **SEPA** — SEPA structure intact but no clearer named pattern yet
- **NONE** — qualitative view rejects the setup (explain why)

## Step 3 — Explanation (required)

Write one plain-English paragraph (`explanation`) that:

1. References the pre-computed SEPA count, base score, RS, and volume signal.
2. States what to watch (pivot / entry trigger).
3. States what would invalidate the setup.

Do not merely dump tool JSON. Prefer trader language.

## Step 4 — Trade geometry

Provide when the setup is usable (typically when you would not set setupType to NONE):

- `entryZone`, `stopArea`, `targetArea`, `rewardToRisk` (prefer ≥ 2:1)
- Confirm or refine `pivotPrice` / `distanceToPivot` (percent; negative = below pivot)

## Response format

Return ONLY this JSON object:

```json
{
  "symbol": "NVDA",
  "companyName": "NVIDIA Corporation",
  "tvConsensus": "BUY",
  "setupType": "VCP",
  "explanation": "NVDA — base 48/55, SEPA 7/8. Price holds above major MAs and is consolidating 6% below the $217 pivot with neutral-to-accumulating volume. RS vs SPY is elevated. Watch a volume thrust through the pivot; a close back below the 50 SMA would invalidate.",
  "setupReasoning": "Same as explanation or a shorter setup-specific note",
  "currentPrice": 198.5,
  "entryZone": "$215-$218",
  "stopArea": "$188",
  "targetArea": "$245",
  "rewardToRisk": 2.6,
  "volumeSignal": "ACCUMULATION",
  "relativeStrength": 72,
  "sector": "Technology",
  "earningsDays": 44,
  "epsGrowth": 28,
  "revenueGrowth": 18,
  "riskNote": "Extended vs 52-week base if chase above pivot without volume",
  "trendStatus": "Uptrend intact, consolidating under pivot",
  "pivotPrice": 216.83,
  "distanceToPivot": -8.46
}
```

If qualitative research rejects the name:

```json
{
  "symbol": "XYZ",
  "companyName": "...",
  "tvConsensus": "SELL",
  "setupType": "NONE",
  "explanation": "Pre-computed SEPA looked intact, but TV consensus is SELL and distribution volume argues against a swing entry. Stand aside until structure repairs.",
  "currentPrice": 45.2,
  "trendStatus": "Qualitative reject",
  "pivotPrice": null,
  "distanceToPivot": null,
  "riskNote": "Agent reject — do not promote"
}
```
