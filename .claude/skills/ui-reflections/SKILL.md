---
name: ui-reflections
description: >
  Change Trade Reflections at /reflections. Use for thesis filters, lesson
  cards, settlement stats, and the pending banner. Requirement AR-F12.
  /journal only redirects here. Desk layout with rail + stage.
---

# Reflections UI

Route `/reflections`. Uses the desk layout pattern (atmosphere + command bar + rail + stage + action bar), matching Risk/Discover/Analysis. `/journal` redirects here. Do not add a second journal route. Requirement AR-F12. The agent procedure that writes a lesson is `trade-reflection`. This skill is the screen.

## Architecture

Page shell: `web/src/app/(dashboard)/reflections/page.tsx` imports `reflections-desk.css` and renders `<ReflectionsDesk />`.

All components live under `web/src/components/reflections/`:

| Component | Purpose |
|-----------|---------|
| `ReflectionsDesk.tsx` | Orchestrator — manages filters, selection, stageView state. Wraps in Suspense. |
| `ReflectionsCommandBar.tsx` | Glass command bar — title, filter pills (thesis + status), symbol search, settlement trigger button, pending/failed badges |
| `ReflectionsRail.tsx` | Left panel — 6 stat cards, thesis outcome PieChart donut, setup breakdown mini-table |
| `ReflectionsStage.tsx` | Right panel — dashboard view (charts + lessons + timeline) or timeline-only view. Shows detail panel when a reflection is selected. |
| `ReflectionCard.tsx` | Accordion card — symbol, setup, R-multiple, thesis outcome, alpha, dates. Expandable body with trade metrics, AI reflection, lesson. |
| `ReflectionDetailPanel.tsx` | 3-tab detail: Reflection (thesis + AI text + lesson), Trade Facts (prices, R, alpha, benchmark), Links (position/proposal) |
| `LessonLibrary.tsx` | Grid of lesson cards with setup filtering |
| `PendingBanner.tsx` | Settlement pending/failed banner with trigger button |
| `ReflectionsEmptyState.tsx` | Empty state with learning loop explainer cards |
| `ReflectionsActionBar.tsx` | Bottom bar — Dashboard/Timeline view toggle, "settled X ago" text |
| `helpers.ts` | Shared constants and utilities — `THESIS_OUTCOMES`, `STATUSES`, `thesisOutcomeConfig()`, `statusConfig()`, `rMultipleColor()`, `formatR()`, `formatReflectionPct()` |

CSS: `web/src/app/(dashboard)/reflections/reflections-desk.css` — follows desk pattern from `risk-desk.css`.

## Procedure

1. Data hooks are `useReflections`, `useSettlementStats`, and `useTriggerSettlement` from `use-reflections.ts`. The desk is wrapped in `Suspense` for `useSearchParams`.
2. Filters are thesis outcome and reflection status, rendered as pills in the command bar. Keep the unions `THESIS_OUTCOMES` and `STATUSES` in `helpers.ts`. `thesisOutcomeConfig` and `statusConfig` own labels and colors. Settled cards show thesis outcome. Pending and other statuses show the status chip, not a fabricated outcome.
3. The rail shows 6 metric cards (win rate, avg R, thesis accuracy, avg alpha, total trades, lessons extracted), a thesis outcome PieChart donut, and a setup breakdown mini-table. Clicking a setup row filters the stage. Do not recompute accuracy with a different denominator than `stats.thesisAccuracy`.
4. The stage has two views: "dashboard" (charts + lesson library + reflection timeline) and "timeline" (reflection timeline only), toggled by the action bar. When a reflection is selected, the stage shows the `ReflectionDetailPanel`.
5. `LessonLibrary` lists rows whose status is `SETTLED` and that have a `lesson`. A settled row without a lesson stays off that list.
6. `PendingBanner` and the command bar badge tell the trader about pending/failed reflections. Triggering settlement calls `useTriggerSettlement`. It does not invent lesson text — the agent writes that through the reflections API.
7. R coloring uses `rMultipleColor` from `helpers.ts`. Positive and negative R use profit and loss CSS vars. Empty and error use `EmptyState`. Do not show 0% accuracy when stats failed to load.
8. Charts use recharts: `AreaChart` for R-Multiple timeline, `BarChart` for monthly R, `PieChart` for thesis outcome donut. Follow the `ui-charts` skill for chart conventions.
9. Failed reflections show `retryCount` and `failedReason`. The settlement service retries FAILED reflections up to 3 times.

## Files

- Page: `reflections/page.tsx`
- CSS: `reflections/reflections-desk.css`
- Components: `web/src/components/reflections/*.tsx`
- Hooks: `web/src/lib/hooks/use-reflections.ts`
- Helpers: `web/src/components/reflections/helpers.ts`
- `use-journal.ts` is not this page.
