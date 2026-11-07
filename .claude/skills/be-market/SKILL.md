---
name: be-market
description: >
  Change market-data API routes. Use for quotes, bars, clock, calendar,
  movers, most-active, news, and the regime endpoint. Data comes from the
  broker adapter or the local regime classifier. Requirement AR-F01.
---

# Market data

Routes under `web/src/app/api/market/` and `web/src/app/api/quotes/`. Services: `quote-service.ts`, `regime-classifier.ts`.

## Procedure

1. `GET /api/quotes` and `GET /api/quotes/:symbol` use `getQuoteService()`. That service reads Redis key `quote:{symbol}` (5 seconds, or 3 seconds when the quote was filled from a batch) and on a miss calls `getBroker()`. The file comment says IBKR. The call is `getBroker()`, so the configured adapter answers. Bars, clock, calendar, movers, most-active, and news routes call `getBroker()` themselves. Do not call Alpaca or IBKR hosts from a route.
2. A Redis error in the quote cache returns a miss and then the broker. A failed broker quote stays an error. Do not invent a price. `GET /api/quotes/stream` polls the quote service about every 5 seconds and uses `getSession`, not `requireAuth`.
3. `GET /api/market/regime` uses `regime-classifier.ts` (SPY and VIX style inputs, Redis TTL `REGIME_CACHE_TTL_S`). It calls Hermes only when `REGIME_USE_AGENT=1` (`be-hermes`). The classifier result is advisory for sizing. It is not an order.
4. Streams: `quotes/stream` and `trade-updates/stream` push broker events. They require auth. They do not accept a client-supplied broker URL.
5. Corporate actions are `GET /api/corporate-actions` and `use-corporate-actions` on the client. Read that route before changing split or dividend handling. Adjustment of positions belongs in the corporate-action service path, not in the chart component.

Stale data fails closed for new exposure (`be-risk`, `be-orders`). Showing a stale quote on a chart with a timestamp is allowed. Submitting on it is not.
