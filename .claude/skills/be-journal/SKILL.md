---
name: be-journal
description: >
  Change the journal API. Use for journal-service and /api/journal.
  Entries are operator notes. They are not trade reflections and they do not
  settle a position.
---

# Journal

`web/src/lib/services/journal-service.ts`. Routes: `web/src/app/api/journal/route.ts` (`GET` list, `POST` create) and `journal/[id]/route.ts` (`GET` one, `PATCH` update). All require auth. List default limit is 50.

`createJournalEntry` stores symbol (uppercased), setup type, optional position id, dates, prices and R as fixed 4-decimal strings, rationale, exit analysis, lessons, `ruleAdherence` as a boolean map, tags, and `wouldTakeAgain` of `YES`, `NO`, or `MAYBE`.

The reflections page is `/reflections` and `/journal` redirects there (`ui-reflections`). This API still exists. Reflections are `be-settlement` (`PENDING` then `SETTLED`, written by the settlement scan and optionally Hermes). Do not insert a journal row from `runSettlementScan`, and do not mark a reflection `SETTLED` from this service.

A journal lesson is not past context for analysis. `getPastContext` reads settled reflections only.
