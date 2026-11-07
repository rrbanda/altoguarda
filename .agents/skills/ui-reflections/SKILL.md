---
name: ui-reflections
description: >
  Change Trade Reflections at /reflections. Use for thesis filters, lesson
  cards, settlement stats, and the pending banner. Requirement AR-F12.
  /journal only redirects here.
---

# Reflections UI

Route `/reflections`. The screen is the large file `web/src/app/(dashboard)/reflections/page.tsx`. Title on the page is Trade Reflections. `/journal` redirects here. Do not add a second journal route. Requirement AR-F12. The agent procedure that writes a lesson is `trade-reflection`. This skill is the screen.

## Procedure

1. Data is `useReflections`, `useSettlementStats`, and `useTriggerSettlement`. The page is wrapped so `useSearchParams` has `Suspense`.
2. Filters are thesis outcome and reflection status. Keep the existing unions `THESIS_OUTCOMES` and `STATUSES`. `thesisOutcomeConfig` and `statusConfig` own the labels. Settled cards show the thesis outcome. Pending and other statuses show the status chip, not a fabricated outcome.
3. `IntelligenceDashboard` shows thesis accuracy from `stats.thesisAccuracy` and the confirmed count. `ThesisBreakdown` and `SetupPerformance` read the same stats object. Do not recompute accuracy in the component with a different denominator.
4. `LessonLibrary` lists rows whose status is `SETTLED` and that have a `lesson`. A settled row without a lesson stays off that list.
5. `PendingBanner` tells the trader that pending rows still need a thesis outcome and lesson. Triggering settlement calls `useTriggerSettlement`. It does not invent the lesson text. The agent writes that through the reflections API.
6. R coloring is `rMultipleColor`. Positive and negative R use profit and loss. Empty and error use `EmptyState`. Do not show a 0% accuracy card when stats failed to load.

## Files

`reflections/page.tsx`, `use-reflections.ts`. `use-journal.ts` is not this page.
