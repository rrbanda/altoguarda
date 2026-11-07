---
name: ui-briefings
description: >
  Change the briefings browser at /briefings. Use for morning, end of day,
  weekly, monthly, and quarterly types, date navigation, and section status.
  Requirement AR-F01. The page reads stored briefings. It does not generate them.
---

# Briefings UI

Route `/briefings`. Page `web/src/app/(dashboard)/briefings/page.tsx`. Data is `useBriefings`. Requirement AR-F01. Generation stays with the Hermes briefing skills. This screen only reads.

## Procedure

1. Types are the `BRIEFING_TYPES` array: `MORNING` (Daily 8:00 AM ET), `EOD` (Daily 4:15 PM ET), `WEEKLY` (Saturday 10 AM ET), `MONTHLY` (1st Saturday), `QUARTERLY` (Jan/Apr/Jul/Oct). Default selection is `MORNING`. Changing type resets the selected briefing to the first in the new list.
2. `getDateRange` and `navigateBack` / `navigateForward` move the anchor by day, week, month, or quarter to match the type. `formatTargetDate` labels the selected briefing. Do not invent a sixth type in the client.
3. `BriefingView` lists `sections`. Each section shows `title`, `SectionStatusBadge` for `status`, and `content` as text. Do not render section content as HTML.
4. `DateList` marks a row when a section has a warning status. Keep that mark. It is not a trade signal.
5. Empty copy names the type and says the Hermes agent creates them on the schedule. Loading is `BriefingsLoadingSkeleton`. Error uses `EmptyState`.
6. The overview Briefings tab is a different component. Edit it only under `ui-overview`.

## Files

`briefings/page.tsx`, `use-briefings.ts`, `BriefingSection` from the briefing service types.
