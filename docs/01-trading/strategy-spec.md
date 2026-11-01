# Strategy specification template — READY (DEC-05 approved 2026-10-31)

## Why this matters
"Buy dips" or "RSI < 30" is not implementable trading logic. The strategy must be reproducible without discretionary LLM interpretation.

## Required fields per versioned strategy
- Identifier and semantic version, rationale, status DRAFT/APPROVED/RETIRED.
- Market, instrument inclusion/exclusion, minimum liquidity, trading session.
- Observable setup conditions with precise timeframe and lookback; how bars are adjusted.
- Trigger rule (intrabar versus completed bar), entry window, expiry and repeat signals.
- Position sizing inputs and policy interaction.
- Stop/invalidation selection, take-profit/trailing/timeout exits and gaps.
- Earnings/news/corporate-action handling, trading halts, partial fills and session boundaries.
- Rank score formula, tie-break, confidence *calibration* if claimed.
- Costs, slippage, survivorship, point-in-time data, walk-forward validation and benchmark.
- Explicit "DO NOT TRADE" conditions.

## Approved strategy STRAT-001 (DEC-05)
Minervini SEPA trend template with VCP (Volatility Contraction Pattern) and
pullback entries. Daily higher-trend alignment plus defined pullback with
renewed volume. Exact entry/exit rules, position sizing, and stop placement
defined in CONFIG.md and skill procedures (`evaluate-setup`, `draft-trade-plan`,
`execute-entry`). Walk-forward validation required before live activation
per DEC-15.

## Acceptance tests for each approved strategy
Given time-stamped bars and a frozen strategy version, two independent runs produce exactly the same setup decision; missing or incomplete bars block the signal; split-adjustment and time-zone boundaries are tested; entry/exit instructions do not exceed risk policy.
