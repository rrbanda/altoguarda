---
name: be-performance
description: >
  Change performance stats computed from closed positions. Use for
  performance-service and /api/performance. Requirement AR-F12 reporting.
  This is not a backtest runner and it is not live-fill evidence.
---

# Performance

`web/src/lib/services/performance-service.ts`.

`GET /api/performance/stats` returns `computePerformanceStats`. `GET /api/performance/trades` returns `getTradeResults` (default limit 100). Both require auth.

Stats are computed from closed rows in the `positions` table: win rate, average R, profit factor, expectancy, max consecutive losses, average holding days, best and worst trade, realized P&L, and breakdowns by setup type and month. The file comment calls the Sharpe figure simplified. Do not replace it with a new formula in a UI task.

There is no backtest job, no parameter sweep, and no route that replays historical orders. AR-F15 and AR-F16 are specified and not this service. Do not add them here.

Paper closes and live closes are rows in the same table only if the process that wrote them was that mode. The service does not filter by `TRADING_MODE`. Do not title an API field `verifiedLive`. The UI skill `ui-performance` maps these fields. Change the mapper in the same edit if you rename a key.

Empty history returns zeros and null best/worst. Do not throw to invent a sample curve.
