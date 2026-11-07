---
name: web-ui-surfaces
description: >
  End-to-end map of every Altoguarda web screen as implemented: route, file,
  components, and data hook. Use when adding, moving, or changing a page so
  the edit stays on the surface that already owns it.
---

# Web UI surfaces, as built

Procedure: [ui-ux](../ui-ux/SKILL.md). Chrome: [web-ui-shell](../web-ui-shell/SKILL.md). Each route below has its own skill named in the `ui-ux` catalog. Open that skill before editing the screen. Shared procedures are `ui-charts`, `ui-feedback`, `ui-accessibility`, and `ui-motion`.

Every path below except `/login` is a child of `web/src/app/(dashboard)/` and receives the shell. Data hooks live in `web/src/lib/hooks` and call same-origin `/api` routes through SWR. `fetcher` throws `ApiError` on non-2xx.

## Route map

| Route | File | How it is built | Data |
|-------|------|-----------------|------|
| `/` | `(dashboard)/page.tsx` | `StatusStrip`, `OverviewShell` tabs: Portfolio, Orders, Risk, Briefings, Activity. Components under `components/overview/`. | `useAccount`, `usePositions`, `useRisk`, `useAlerts`, `useProposals` |
| `/discover` | `discover/page.tsx` | `components/discovery/*`: context bar, scan progress, three columns, briefing card, suggestions, funnel, detail panel, reject modal. Qualified / On Deck / Actionable. Internal stage for Qualified may still be `WATCHLIST`. | `useMarketRegime`, `useDiscoverPipeline`, promote/demote/reject hooks, `useScanStream` |
| `/analysis` | `analysis/page.tsx` | Thin page. UI is `components/analysis/AnalysisBriefPage.tsx` plus `analysis-stage.css`. Also `BriefVerdict`, `BriefLive`, `BriefEvidence`, `BriefActions`, `BriefArchive`, `BriefEmpty`, `AnalysisCommandBar`, `phases.ts`, `conviction.ts`. | `use-analysis`, `use-analysis-stream`. Draft Plan reads server mode from `GET /api/settings/mode`. |
| `/watchlist` | `watchlist/page.tsx` | Markup lives in the page. Buy-point alerts. Not the Discover board. | `useWatchlist` |
| `/proposals` | `proposals/page.tsx` | Markup in the page. `components/proposals/AnalysisPanel.tsx` for the linked analysis. Tabs include pending. | `useProposals`. Approve and reject call proposal APIs. |
| `/approvals` | `approvals/page.tsx` | `redirect("/proposals?tab=pending")` | None |
| `/orders` | `orders/page.tsx` | Markup in the page. Bracket role and status come from `@/types/trading`. | `useOrders` |
| `/positions` | `positions/page.tsx` | Markup in the page. | `usePositions` |
| `/performance` | `performance/page.tsx` | Page plus `components/performance/EquityCurve`, `RDistribution`, `MonthlyReturns`. | `usePerformanceStats`, `useTradeResults` |
| `/reflections` | `reflections/page.tsx` | Large page file, title Trade Reflections. Filters, settlement trigger. | `useReflections`, `useSettlementStats`, `useTriggerSettlement` |
| `/journal` | `journal/page.tsx` | `redirect("/reflections")`. `useJournal` still exists and is unused by this page. | None |
| `/risk` | `risk/page.tsx` | Reuses `CircuitBreakers` and `RegimeCard` from overview. | `useRisk`, `usePositions`, `useAccount` |
| `/health` | `health/page.tsx` | Markup in the page. Service cards. | `useHealthServices` |
| `/alerts` | `alerts/page.tsx` | Markup in the page. Severity filters, acknowledge. | `useAlerts` |
| `/briefings` | `briefings/page.tsx` | Markup in the page. | `useBriefings` |
| `/audit` | `audit/page.tsx` | Markup in the page. Calls `useSWR` directly. Verify button hits `GET /api/audit?verify=true`. Filter list is the `EVENT_TYPES` array in that file. No edit or delete. | `fetcher` |
| `/settings` | `settings/page.tsx` | Account, server mode chip, read-only strategy numbers, notification rows that do not save. | `useAccount`, `useSWR("/api/settings/mode")`, `useSWR` for config |
| `/chat` | `chat/page.tsx` | Shell header plus a second bar (thread portal, `AgentStatusButton`, `ModeBadge`). `components/chat/ChatThread.tsx` holds the thread, composer, and a footer that prints `useTradingMode()`. | Assistant UI runtime. Not a SWR list. |
| `/login` | `app/login/page.tsx` | Outside the dashboard layout. Passphrase form. | `useAuth` |

There is no `/replay` page. Do not add one unless the issue is AR-F16 and names that id.

## Where to edit

| Task | Touch these | Leave alone |
|------|-------------|-------------|
| Discover board, scan progress, candidate detail | `discover/page.tsx`, `components/discovery/*`, `use-discover-pipeline.ts` | `scan-market` skill, SEPA math on the server |
| Analysis brief, phases, Draft Plan | `components/analysis/*`, `lib/analysis/draft-plan-gate.ts` | Do not POST `/api/proposals` from the agent stream. Draft Plan is the user button. |
| Proposal list and approve | `proposals/page.tsx`, `use-proposals.ts` | Do not approve from Analysis |
| Positions or orders tables | That page file | Shared order types in `@/types/trading` only if the field already exists |
| Reflections | `reflections/page.tsx`, `use-reflections.ts` | Do not revive `/journal` as a second screen |
| Audit | `audit/page.tsx` | Do not add a hash rewrite |
| Settings | `settings/page.tsx` | Do not persist a mode toggle |
| Overview tabs | `components/overview/*` and `(dashboard)/page.tsx` | Risk page if the task is only the home tab |
| Shell-wide | `components/shell/*`, `(dashboard)/layout.tsx` | See web-ui-shell. Recheck `/` and `/chat`. |

## States a page already owes

Match the page you are in.

- Loading: `Skeleton` or `CardSkeleton` or `TableRowSkeleton`.
- Empty: `EmptyState` with a sentence about what is missing and, when the page already has one, a link to the next step.
- Error: the hook's error branch. Do not render an empty list when the request failed.
- Discover must keep the selected candidate id and derive the row from the latest pipeline lists, so a refresh does not flash a stale object.
- Analysis states are Idle, Live, Complete, and Failed inside `AnalysisBriefPage`. Live phases are `technical`, `fundamental`, `sentiment`, `news`, `debate`, `risk`. `lessons` is not a live stream phase.

## Requirement ids for handoff

| Surface | Id |
|---------|----|
| Health, briefings, audit, settings mode display | AR-F01 |
| Discover | AR-F02 |
| Analysis | AR-F03, AR-F05 |
| Catalysts inside Discover detail and Analysis | AR-F04 |
| Proposals | AR-F06, AR-F08 |
| Risk | AR-F07 |
| Orders, positions | AR-F09, AR-F10, AR-F11 |
| Performance, reflections | AR-F12 |
| Alerts, watchlist | AR-F13 |
| Chat | AR-F14 |

AR-F15 has no page. AR-F16 has no page. Say that in the handoff instead of inventing the screen.
