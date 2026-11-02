---
name: evaluate-candidate
description: >
  Evaluate a single stock as a swing-trade candidate. Uses momentum-mcp
  tools to assess technicals, fundamentals, and trend quality. Returns a
  structured JSON score card. Called once per stock by the web-side scan
  orchestrator, NOT as a bulk scan.
version: 1.0.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Screening, Swing-Trading, Single-Stock, Scanner]
    related_skills: [scan-market, evaluate-setup, assess-market-regime]
---

# Evaluate Candidate

Evaluate ONE stock as a swing-trade candidate and return a structured
JSON score card. This skill is invoked once per stock by the web dashboard's
sequential scan orchestrator.

## Important

- Analyze only the ONE stock provided in the user message.
- Return ONLY a JSON object — no markdown, no explanation, no preamble.
- Be thorough but fast — you have ~60 seconds per stock.
- If a tool call fails, score based on what data you have. Do not stop.

## Step 1 — Gather Data

Call these momentum-mcp tools in order. If one fails, continue with the rest.

### 1a. TradingView Consensus
Call `get_tv_analysis` with the symbol and interval `1d` (daily).
Extract: recommendation (BUY/SELL/NEUTRAL/STRONG_BUY/STRONG_SELL),
oscillator and moving average signals.

### 1b. Fundamentals
Call `get_fundamentals` with the symbol.
Extract: market cap, P/E, EPS growth, sector, next earnings date.

### 1c. Historical Price Data (if steps 1a-1b look promising)
Call `get_historical_data` with the symbol, timeframe `1Day`, limit 60 (3 months).
Assess: trend direction, MA alignment, support/resistance levels, volume pattern.

Skip this step if TradingView consensus is STRONG_SELL or SELL.

## Step 2 — Score (0-100)

| Factor | Max Points | How to Score |
|--------|-----------|--------------|
| TradingView consensus | 30 | STRONG_BUY=30, BUY=22, NEUTRAL=10, SELL=0, STRONG_SELL=0 |
| MA alignment | 20 | Price above both 50 & 200 SMA = 20; above 50 only = 12; above 200 only = 8; below both = 0 |
| Relative strength | 15 | Outperforming SPY 3m = 15; 1m only = 10; underperforming = 0 |
| Earnings/fundamentals | 15 | Positive EPS growth = 15; flat = 7; negative or no data = 0 |
| Volume pattern | 10 | Above-avg volume on up days (accumulation) = 10; neutral = 5; distribution = 0 |
| Trend quality | 10 | Clean higher-highs/lows = 10; mixed = 5; downtrend = 0 |

## Step 3 — Classify Setup Type

Based on the price action pattern:
- **VCP**: Tight consolidation near highs, declining volume contractions
- **PULLBACK**: Uptrend pulling back to 21 EMA or 50 SMA support
- **BREAKOUT**: Breaking above resistance on above-average volume
- **RS_LEADER**: Outperforming SPY, in defined uptrend
- **NONE**: No clear swing setup, or disqualified

## Step 4 — Disqualification Check

Set score = 0 and setupType = "NONE" if ANY of these are true:
- TradingView consensus is STRONG_SELL or SELL
- Price is below the 200-day moving average AND falling
- RSI > 80 (severely overbought, poor entry timing)
- Earnings within 3 trading days (binary event risk)

## Step 5 — Trade Geometry (only if score >= 50)

For qualifying candidates, determine:
- **entryZone**: Price range for entry (e.g. "$173-$176")
- **stopArea**: Below key support where setup invalidates (e.g. "$168")
- **targetArea**: First upside target — prior high or measured move (e.g. "$190")
- **rewardToRisk**: (target - entry) / (entry - stop), minimum 2:1 required

## Response Format

Return ONLY this JSON object. No other text.

```json
{
  "symbol": "AAPL",
  "companyName": "Apple Inc.",
  "score": 85,
  "setupType": "VCP",
  "currentPrice": 175.50,
  "entryZone": "$173-$176",
  "stopArea": "$168",
  "targetArea": "$190",
  "rewardToRisk": 2.8,
  "volumeSignal": "ACCUMULATION",
  "relativeStrength": 88,
  "sector": "Technology",
  "earningsDays": 45,
  "riskNote": "Near all-time high",
  "trendStatus": "Strong uptrend, above all major MAs"
}
```

If disqualified or score < 50:

```json
{
  "symbol": "XYZ",
  "companyName": "...",
  "score": 15,
  "setupType": "NONE",
  "currentPrice": 45.20,
  "trendStatus": "Below 200 SMA, downtrend. Disqualified."
}
```
