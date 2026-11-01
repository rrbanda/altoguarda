# Notification requirements — DRAFT

## Categories
Urgent: unknown broker order, unprotected position, live risk violation, credential failure, reconciliation drift. Important: approval request, entry activated, protective exit filled, order rejected, strategy invalidated. Routine: morning briefing, end-of-day journal and weekly performance.

## Rules
Urgent events bypass normal recommendation frequency caps but remain deduplicated by event ID. Notifications must include environment (PAPER/LIVE), event timestamp, account alias and actionable deep link. Sensitive account data must be masked; delivery failures recorded. Avoid notifications that assert orders executed before broker reconciliation.

## Decisions resolved
Channels (CLI + Telegram + Email), quiet hours (21:00–07:00, URGENT bypass),
escalation chain (5/15/30 min), data masking rules, and delivery SLAs approved
in DEC-13 (2026-10-31). See `open-decisions.md` for full record.
