# Risk policy v0.1 — APPROVED (DEC-06, 2026-10-31), not authorized for live

## Core safety invariant
A trade may be submitted only when instrument, account, quote, session, quantity, buying power, owner approval, live mode authorization and all portfolio policy checks pass on the final order payload.

## Proposed V1 starting limits (require owner approval)
- Long-only, fully paid cash equities; no leverage, shorting, options or derivatives.
- Planned stop-risk <= **0.5%** of current reconciled account equity per new trade (example $125 on $25k), subject to price-gap caveat.
- Notional <= **20%** of equity per single symbol; enforce aggregate sector/correlated concentration caps once values approved.
- Before opening trades, evaluate free buying power, unsettled cash where applicable, open orders, existing positions, event windows, market sessions and worst-case account exposure.
- No new exposure during unknown broker state, stale prices, risk outage, unsupported account state or trading halt.
- Define maximum total concurrent planned stop-risk, daily loss stop, total portfolio drawdown pause, earnings blackout window, spread and liquidity limits before go-live.

## Policy outputs
`ALLOW`, `BLOCK(reason_codes)`, `REQUIRES_REVIEW`; always include policy version, timestamp, evaluated inputs and trace ID. Only `ALLOW` is eligible for approval and submission.

## Stop realism
Stop orders are conditional instructions, **not guaranteed loss caps**. Price gaps, halts, low liquidity and broker behavior can result in larger actual losses. Portfolio stress analysis must not use the stop as worst-case guaranteed fill.

## Approval binding
Require authenticated user identity, account ID, symbol/instrument, side, quantity, order type, limit price, time-in-force, stop/target instructions, max slippage/drift, expiry, mode, proposal hash and policy version. Any material change invalidates the approval and requires reapproval.

## Emergency controls
Owner can pause all new exposure, review/cancel open entry orders, inspect protective exits and trigger managed emergency closures. The kill switch must not silently remove protection or assume flattening succeeded without fill confirmation.
