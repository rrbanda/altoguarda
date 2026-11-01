# Performance measurement & empirical validation — DRAFT

## Portfolio metrics
Report separately: total return, realized P&L, unrealized P&L, gross/net of fees, cash flows, profit factor, expectancy in R, win/loss ratio, volatility, max drawdown, gross/net exposure, turnover, commissions, fees, slippage and tax estimates (not part of broker P&L unless specified).

## Standards
- Broker reconciled fills and fees are the source of truth for actual trading performance.
- Time-weighted returns help remove impact of external deposits/withdrawals; money-weighted returns when appropriate; label methodology.
- No annualizing a small paper sample without context; clearly distinguish historical simulation, broker paper and broker live results.
- Net performance must compare to preselected benchmark and account for cash drag.
- Evaluate out-of-sample and walk-forward windows, cross-regime behavior, strategy degradation and multiple-testing/data-snooping effects.
- Keep losing trades visible; do not claim a strategy is profitable from selected examples.

## Promotion gates (approved — DEC-15)
Before live activation: 50+ paper trades over 60+ days, positive expectancy,
profit factor > 1.0, max drawdown < PROMOTE_MAX_PAPER_DRAWDOWN_PCT, 95%+
execution accuracy, zero unresolved reconciliation mismatches. See DEC-15 in
`open-decisions.md` and `paper-trading-strategy.md` for the full evidence
ladder and what paper data can and cannot prove.

A profitable backtest alone is never sufficient. Paper trading proves
operational readiness, not financial edge.
