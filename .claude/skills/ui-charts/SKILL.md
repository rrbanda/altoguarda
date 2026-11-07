---
name: ui-charts
description: >
  Change Altoguarda price and performance charts. Use for PriceChart,
  Sparkline, EquityCurve, RDistribution, and MonthlyReturns. All charts
  use Recharts. Do not add a second chart library.
---

# Charts UI

All charts use Recharts. Do not add a second chart library.

## Shared theme

`web/src/lib/chart/recharts-theme.ts` exports shared constants: `CHART_TOOLTIP`, `CHART_TOOLTIP_LABEL`, `CHART_GRID`, `CHART_AXIS`, `CHART_XAXIS`, `CHART_YAXIS`, `CHART_ANIMATION`, `CHART_ACTIVE_DOT`, `CHART_COLORS`, `CHART_MARGIN`, and `profitLossColor()`. Import these instead of writing inline styles.

`web/src/components/ui/ChartCard.tsx` wraps charts with a consistent card + title + optional subtitle/legend. Use it instead of bare `Card`/`CardTitle`.

## Price charts

`web/src/components/ui/PriceChart.tsx` renders candlestick charts using Recharts `ComposedChart` with a custom `CandleShape` SVG renderer. Props are `data` candles (`time` as `YYYY-MM-DD`, open, high, low, close, optional volume), optional `lines` (`PriceLine`: price, color, label, solid or dashed or dotted), optional `overlays` (`ChartOverlay` for SMA-style lines), and `height`. The component is memoized. `visibleBars` slices the data to the last N bars.

Used by `CandidateDetailPanel`, `DetailOverviewTab`. Overlay and price-line colors for entry, stop, and target must match the rest of the app: stop uses the loss token, target uses the profit token, entry uses accent or foreground. A line is a level, not an order.

`web/src/components/ui/Sparkline.tsx` is the small inline series on candidate cards, the regime sidebar, and `EquityCard`. It takes numeric `data` and a height. Do not put axes, crosshairs, or order buttons on a sparkline.

## Risk charts

`web/src/components/risk/EquityCurveChart.tsx` renders equity + drawdown using Recharts `ComposedChart` with `Area` (equity) and `Line` (drawdown %) on dual Y axes. Uses the shared theme.

## Performance charts

`EquityCurve`, `RDistribution`, and `MonthlyReturns` in `web/src/components/performance/` use Recharts with `ChartCard` wrapper and shared theme. `EquityCurve` returns null when `data` is empty. Gradient ids use `useId()` so multiple curves do not share one paint. Positive end-versus-start uses `--color-profit`. Negative uses `--color-loss`.

`RDistribution` colors bars from the sign of R and draws a reference line at zero. Do not clip negative R off the chart.

Tooltips format currency with `formatCurrency` and R with the page's R formatter. Do not show more precision than those helpers.

## Reflections charts

`web/src/components/reflections/ReflectionsStage.tsx` contains `RMultipleTimeline` (AreaChart) and `MonthlyRChart` (BarChart), both using `ChartCard` and shared theme.

`web/src/components/reflections/ReflectionsRail.tsx` contains the thesis outcome donut (PieChart) with percentage labels.

## Procedure

1. New charts use Recharts with `ChartCard` wrapper and shared theme from `recharts-theme.ts`.
2. Empty data is an empty state in the parent, not a fake flat line at zero, unless the series is truly zero.
3. Charts do not fetch. Parents pass data from the existing hooks (`use-chart-data`, `use-historical-bars`, performance hooks).
4. Color utilities in `web/src/lib/chart/colors.ts`: `OVERLAY_COLORS` for SMA/entry/stop/target colors, `RATING_COLORS` for analyst ratings.
