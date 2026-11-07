---
name: be-settlement
description: >
  Change settlement and trade reflections. Use for settlement-service and the
  settlement and reflections routes. Requirement AR-F12. Scores come from
  broker-closed positions. The optional Hermes call writes the lesson text.
---

# Settlement and reflections

`web/src/lib/services/settlement-service.ts`. Routes: `web/src/app/api/settlement/route.ts`, `settlement/stats/route.ts`, `settlement/trigger/route.ts`, `reflections/route.ts`, `reflections/context/route.ts`. The timer is `be-jobs` (`runSettlementScan` every 120 seconds by default).

## Procedure

1. A scan finds closed positions that are not yet settled. It computes return, alpha versus the benchmark the service already uses, R-multiple, and holding time from stored fills. Do not invent a fill price. If the close fill is missing, leave the row unsettled and record why.
2. Create the reflection row in `PENDING` until a lesson exists. `SETTLED` requires the outcome fields the reflections page reads (`thesisOutcome`, `lesson`).
3. Hermes is optional and uses `be-hermes`. The model writes the lesson. It does not change risk limits or reopen the position. If Hermes is down, the numeric settlement still persists and the lesson stays empty.
4. `GET /api/reflections/context` is what analysis injects as past lessons. Return settled lessons for that symbol. Do not return pending drafts as if they were lessons.
5. `POST /api/settlement/trigger` runs a scan on demand. It is the same function as the job. Do not start a second algorithm.
6. Stats for the reflections dashboard (`thesisAccuracy`, breakdown, setup performance) are computed in this service. The UI must not divide a different set of rows and show another percentage (`ui-reflections`).
