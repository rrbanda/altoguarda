---
name: ui-charts
description: >
  Change Altoguarda price and performance charts. Use for PriceChart,
  Sparkline, EquityCurve, RDistribution, and MonthlyReturns. Candles use
  lightweight-charts. Performance series use Recharts. Do not add a third
  chart library.
---

# Charts UI

Two libraries are already in the app. Keep that split.

## Price charts

`web/src/components/ui/PriceChart.tsx` wraps `lightweight-charts` v5. Props are `data` candles (`time` as `YYYY-MM-DD`, open, high, low, close, optional volume), optional `lines` (`PriceLine`: price, color, label, solid or dashed or dotted), optional `overlays` (`ChartOverlay` for SMA-style lines), and `height`. The component is memoized. Create the chart in an effect and remove it on cleanup. Do not create a second chart instance on every quote tick. Update series data instead.

Used by `CandidateDetailPanel`, `MiniChartGrid`. Overlay and price-line colors for entry, stop, and target must match the rest of the app: stop uses the loss token, target uses the profit token, entry uses accent or foreground. A line is a level, not an order.

`web/src/components/ui/Sparkline.tsx` is the small inline series on candidate cards, the regime sidebar, and `EquityCard`. It takes numeric `data` and a height. Do not put axes, crosshairs, or order buttons on a sparkline.

## Performance charts

`EquityCurve`, `RDistribution`, and `MonthlyReturns` in `web/src/components/performance/` use Recharts. `EquityCurve` returns null when `data` is empty. The gradient id is `equityGrad`. If two curves mount together, give each gradient a unique id so they do not share one paint. Positive end-versus-start uses `--color-profit`. Negative uses `--color-loss`.

`RDistribution` colors bars from the sign of R and draws a reference line at zero. Do not clip negative R off the chart.

Tooltips format currency with `formatCurrency` and R with the page's R formatter. Do not show more precision than those helpers.

## Procedure

1. New market charts go through `PriceChart` or `Sparkline`. New performance charts go through Recharts next to the existing three.
2. Empty data is an empty state in the parent, not a fake flat line at zero, unless the series is truly zero.
3. Charts do not fetch. Parents pass data from the existing hooks (`use-chart-data`, `use-historical-bars`, performance hooks).
4. Do not import `lightweight-charts` into a performance card or Recharts into a candle panel.
