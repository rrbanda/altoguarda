---
name: ui-discover
description: >
  Change the Discover pipeline UI at /discover. Use for the three columns,
  scan progress, candidate detail, promote, demote, reject, and Deep Analyze.
  Requirement AR-F02. Web owns SEPA scores. This skill is the screen only.
---

# Discover UI

Route `/discover`. Page `web/src/app/(dashboard)/discover/page.tsx`. Components in `web/src/components/discovery/`. Requirement AR-F02.

## Procedure

1. The board is three columns from `useDiscoverPipeline`: `watchlist` shown as Qualified, `onDeck`, `actionable`. The first column's label is Qualified. The API stage may still be `WATCHLIST`. Do not rename that stage in the client.
2. Refresh calls the scan API and stores `scanId`. Progress is `useScanStream`. Cancel clears `scanId`. On complete or error, clear the scan id and `mutate` the pipeline. Start failures set `startError` on `LiveScanProgress`. An empty board plus a pipeline error uses `EmptyState`, not a blank page.
3. Selection stores the candidate id only. Derive the row from the latest lists so an SWR refresh does not flash a stale object.
4. Promote, demote, and reject use `usePromoteCandidate`, `useDemoteCandidate`, and `useRejectCandidate`. Reject opens `RejectReasonModal` and confirms with a reason. Do not delete a row without that reason.
5. Detail is `CandidateDetailPanel`. Deep Analyze navigates to `/analysis` with `symbol`, `auto=1`, and `setup`, `entry`, `stop`, `target` when those prices parse. The Analysis page triggers the run. Discover does not call the analysis trigger itself.
6. Also on the page: `MarketContextBar` via `useMarketRegime`, `DiscoverBriefingCard`, `SuggestionsBanner`, `FunnelStrip`. Charts in the detail panel follow `ui-charts`.
7. This screen does not submit a broker order. Handoff to a proposal stays a later explicit step. Do not put an Approve button on a candidate card.

## Files

`discover/page.tsx`, `components/discovery/*`, `use-discover-pipeline.ts`, `use-scan-stream.ts`, `use-market-regime.ts`. Do not recompute SEPA in the client.
