# ADR-0003: Initial brokerage and API choice
**Status:** SUPERSEDED by [ADR-0004](0004-multi-broker-architecture.md)  
**Date:** 2026-10-31  
**Originally resolved by:** DEC-01 (Alpaca). Superseded by revised DEC-01 (IBKR + Schwab).

## Options
- IBKR Web API / TWS API: confirm account auth, gateway/session operations, supported markets/order types, paper/live routing, available market-data permissions and operational constraints.
- Alpaca Trading API: confirm account eligibility, required order types, market-data entitlements and paper/live environment separation.

## Evaluation scorecard
Reliability of paper/live parity; broker-confirmed bracket/OCO/replace behavior; API session stability; order idempotency/reconciliation behavior; support for partially filled orders; market data and fees; account/country eligibility; operational burden; credential management; rate limits.

## Decision record

**Chosen:** Alpaca Trading API v2  
**Supported order types:** Market, limit, stop, stop-limit, bracket (OCO),
trailing stop. `client_order_id` for idempotency.  
**Environments:** `api.alpaca.markets` (live), `paper-api.alpaca.markets`
(paper). Identical API surface.  
**Known limitations:** PFOF execution model (no DMA), GTC expires after 90
calendar days, US equities only, 200 req/min order rate limit.  
**Fallback:** IBKR Web API as secondary adapter if Alpaca reliability degrades.  
**Fees:** Commission-free equities. Algo Trader Plus $99/mo for SIP data.  
**Approver:** Owner  
**Date:** 2026-10-31

Sources: https://docs.alpaca.markets/us/docs/trading-api .
