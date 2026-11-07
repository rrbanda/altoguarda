---
name: ui-analysis
description: >
  Change the Analysis Decision Brief at /analysis. Use for the empty state,
  live phases, verdict, evidence tabs, archive, keyboard shortcuts, and Draft
  Plan. Requirements AR-F03 and AR-F05. Draft Plan never submits an order.
---

# Analysis UI

Route `/analysis`. Thin page `web/src/app/(dashboard)/analysis/page.tsx` loads `analysis-stage.css` and `AnalysisBriefPage` inside `Suspense`. Components in `web/src/components/analysis/`. Requirements AR-F03 and AR-F05.

## Procedure

1. Server mode comes from `useSWR("/api/settings/mode")`. Treat only the uppercase value `LIVE` as live. Everything else is paper. Do not read `useTradingMode` for Draft Plan.
2. Landing with no runs and nothing in flight renders `BriefEmpty`. Archive (`BriefArchive`, `aria-label="Recent analysis runs"`) shows once any run exists. Do not show the archive on the empty landing.
3. Discover opens `/analysis?symbol&auto=1&setup&entry&stop&target`. Auto-trigger once. Invalid ticker and failed runs use `toast.error`. Cancel calls `useCancelAnalysis` and toasts if cancel fails.
4. Live progress is `BriefLive`. Phase order in `phases.ts`: technical, fundamental, sentiment, news, debate, risk. `lessons` is stored on the brief and is not a live stream step. Do not build persona stations as the first viewport. Motion classes live in `analysis-stage.css` and follow `ui-motion`.
5. Complete state is `BriefVerdict` plus `BriefEvidence`. Evidence is a `tablist`. Default the open tab to the first phase that `phaseHasData` says is filled. Suggested entry, stop, and target are hints, colored as type, not as order buttons.
6. Draft Plan is `BriefActions`. Show it only when `convictionAllowsDraftPlan` and there is no `proposalId`. Paper shows a muted unavailable state. Live shows the block with `role="status"`. The API codes are `CONVICTION_BLOCKED` and `LIVE_CONVICTION_BLOCKED`. Success toasts "Draft proposal created" or "Already drafted" and links to `/proposals?id=`. The button must say a proposal is created and an order is not sent.
7. Keys, when focus is not in a field: `/` focuses `#analysis-ticker-input`. Arrow up and down move the archive selection. Tab and Shift+Tab move across phases that have data. Do not steal those keys from an input.
8. Delete a run only through the existing delete path. Toast on failure. Do not call `/api/proposals` except the draft-proposal route from the button.

## Files

`components/analysis/*`, `lib/analysis/draft-plan-gate.ts`, `use-analysis.ts`, `use-analysis-stream.ts`. Keep the gate and the button on the same BUY / STRONG_BUY rule.
