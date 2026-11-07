---
name: ui-performance
description: >
  Change the performance screen at /performance. Use for stat cards, the equity
  curve, R-multiple histogram, monthly returns, and the trade table.
  Requirement AR-F12. Figures are from closed trades the API returns.
---

# Performance UI

Route `/performance`. Page `web/src/app/(dashboard)/performance/page.tsx`. Charts in `web/src/components/performance/`. Data is `usePerformanceStats` and `useTradeResults`. Requirement AR-F12.

## Procedure

1. Map stats with `mapStats` and trades with `mapTrade` before rendering. Do not chart raw API rows.
2. Loading uses `PerformanceLoadingSkeleton` (`Skeleton`, `CardSkeleton`, `TableRowSkeleton`). Stats error and empty stats use `EmptyState`. Do not draw a zero equity curve to hide an error.
3. Stat cards are `StatCard`. Win and loss context uses profit and loss colors. Setup, regime, and exit badges use `setupBadgeColor`, `regimeBadgeColor`, and `exitBadgeColor`.
4. `EquityCurve` and `RDistribution` are Recharts. `MonthlyReturns` is the month grid. Chart rules are `ui-charts`. An empty equity series renders nothing inside the chart component. The page still owes an empty state around it.
5. Label paper results as paper when the surrounding shell mode is paper. Do not title the page as verified live performance. The screen has no backtest control. AR-F15 is not this page.

## Files

`performance/page.tsx`, `components/performance/EquityCurve.tsx`, `RDistribution.tsx`, `MonthlyReturns.tsx`, `use-performance.ts`.
