---
name: be-briefings
description: >
  Change briefing storage. Use for briefing-service and /api/briefings.
  Requirement AR-F14. Hermes posts a briefing. The web app stores and lists it.
  Types are MORNING, EOD, WEEKLY, MONTHLY, and QUARTERLY.
---

# Briefings

`web/src/lib/services/briefing-service.ts`. Routes: `web/src/app/api/briefings/route.ts` and `briefings/[id]/route.ts`.

Types are `MORNING`, `EOD`, `WEEKLY`, `MONTHLY`, and `QUARTERLY`. `isValidBriefingType` rejects anything else with 400.

`createBriefing` inserts or replaces the row for the same type and `targetDate` (`YYYY-MM-DD`). Sections are `{ title, content, status? }` with status `OK`, `WARNING`, or `CRITICAL`. Content is text. Do not store HTML. Optional fields are regime, summary, action items, metadata, and `hermesSessionId`.

`GET` lists by `type`, `from`, and `to`. `latest=true` with a type returns `getLatestBriefing`. The UI schedules in `ui-briefings` are display copy. This service does not run cron. The web process does not generate the morning note. The model must not curl the POST. `deploy/openshift/base/scripts/publish-briefings.py` reads the briefing fence from cron output and POSTs it.

Discover has a separate `GET /api/discover/briefing` (`discover-briefing.ts`). That is the scan briefing, not this table. Do not write Discover output into `briefings` to merge them.

Both routes call `requireAuth`, including the agent POST. The agent must send `AGENT_API_KEY` or a session (`be-auth`).
