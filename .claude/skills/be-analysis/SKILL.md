---
name: be-analysis
description: >
  Change the analysis run API. Use for trigger, stream, persisted runs, and
  draft-proposal. Requirements AR-F03 and AR-F05. The route calls Hermes.
  Only the draft-proposal route writes a proposal, and only on a user request.
---

# Analysis backend

Routes under `web/src/app/api/analysis/`. Service `web/src/lib/services/analysis-run-service.ts`. Gate `web/src/lib/analysis/draft-plan-gate.ts`. Events `web/src/lib/analysis-events.ts`.

## Procedure

1. `POST /api/analysis/trigger` validates the ticker with the broker, enforces cooldown, creates a run, and calls Hermes (`be-hermes`). The user message is a context packet: position category, portfolio balances and open positions, Discover hints, the server regime snapshot, and past lessons. The system prompt requires `skill_view` of `multi-perspective-analysis` before any market tool. A finished stream with no `skill_view` of that skill is persisted as `REVIEW`. Missing Hermes config is a 503-style configuration failure, not a fake HOLD.
2. `GET /api/analysis/stream` replays events for that symbol from `web/src/lib/analysis-events.ts`. Phase names the UI expects are technical, fundamental, sentiment, news, debate, and risk. Lessons are not a streamed phase. Past lessons are prompt text from `getPastContext`.
3. Persisted statuses in `analysis-run-service.ts` are `RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED`, and `REVIEW`. `DELETE /api/analysis/trigger?symbol=` aborts the Hermes stream. It sets the in-memory run to `FAILED`, writes `CANCELLED` through `updateAnalysisRun`, and returns `CANCELLED`. Leave that split as it is unless the issue is the cancel status.
4. The trigger route also keeps `activeRuns` in memory, keyed by symbol, for the live GET and DELETE. `createAnalysisRun` writes the database row. History the page reloads is `GET /api/analysis/runs`. A missing Hermes JSON block or conviction `REVIEW` is persisted as `REVIEW`. The in-memory object is set to `COMPLETED` in that same finish path.
5. `POST /api/analysis/runs/:runId/draft-proposal` uses `getServerTradingMode` and `getDraftPlanConvictionBlock`. BUY and STRONG_BUY pass. Other convictions return `LIVE_CONVICTION_BLOCKED` or `CONVICTION_BLOCKED`. The handler creates the proposal via `be-proposals`. It does not approve or submit.
6. The Hermes prompt forbids a silent `POST /api/proposals`. Keep that line if you edit the prompt.

Validate route is `analysis/validate`. Use it for ticker checks that must not start a run.
