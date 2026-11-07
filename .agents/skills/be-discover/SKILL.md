---
name: be-discover
description: >
  Change the Discover backend. Use for the scan route, pipeline, scoring
  engine, universe builder, enrichment, and candidate transitions.
  Requirement AR-F02. The web server owns SEPA and scores. Hermes only enriches.
---

# Discover backend

Routes under `web/src/app/api/discover/`. Services: `pipeline-scan.ts`, `scoring-engine.ts`, `universe-builder.ts`, `candidate-service.ts`, `candidate-enrichment.ts`, `candidate-trade-plan.ts`, `discover-briefing.ts`, `discover-suggestions.ts`, `discover-auto-promote.ts`, `discover-invalidation.ts`, `discover-funnel.ts`, `discover-alerts.ts`, `candidate-rehydrate.ts`.

## Procedure

1. `POST /api/discover/scan` builds the universe and scores on the server. It may call Hermes through `be-hermes` for one-name enrichment. The enrichment prompt forbids recomputing SEPA. If Hermes times out, keep the deterministic row.
2. Stored stages in `candidate-service.ts` are `WATCHLIST`, `ON_DECK`, `ACTIONABLE`, `EXECUTED`, and `REJECTED`. Promote moves WATCHLIST to ON_DECK, then ON_DECK to ACTIONABLE. From ACTIONABLE, EXECUTED, or REJECTED, `promoteCandidate` returns the current row. The Discover columns label WATCHLIST as Qualified (`ui-discover`). Write the stored value. Promote, demote, reject, and trade-plan updates go through `candidates/[id]`. `rejectCandidate` requires a reason.
3. Do not add a bulk Hermes scan that replaces `scoring-engine.ts`. `scan-market` in product skills is not this pipeline.
4. Suggestions and auto-promote must not create a proposal or an order. Deep Analyze is a browser navigation, not a server order.
5. Rehydrate and invalidation update stored candidates from new bars. They do not delete audit history.

Scan progress for the UI is the stream route `discover/scan/stream` and `web/src/lib/scan-events.ts`. Publish events there. Do not invent a second bus.
