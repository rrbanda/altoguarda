---
name: be-events
description: >
  Change in-process events and Postgres NOTIFY. Use for event-emitter.ts.
  emitEvent notifies listeners and pg_notify. It does not write the audit
  hash chain.
---

# Events

`web/src/lib/services/event-emitter.ts`.

`onEvent(eventType, handler)` registers an in-process listener and returns an unsubscribe function. `emitEvent` runs those handlers, then `pg_notify`. The channel name replaces `.` with `_`. The payload is `JSON.stringify` of the object you pass. A handler error is logged and the next handler still runs. A NOTIFY error is logged and does not throw to the caller.

Callers today include the kill switch (`kill_switch.activated`) and reconciliation. Alert creation from events goes through `registerAlertEventListeners` in `alert-service.ts` (`be-alerts`).

## Rules

1. This is not `recordAuditEvent`. If the event must survive in the hash chain, call the audit service too (`be-audit`).
2. Do not put secrets in the payload. NOTIFY messages are visible to anything listening on the database.
3. Listeners live in the Node process that registered them. A second Next.js worker does not see `onEvent` registrations. Cross-process delivery is the NOTIFY, and only if something is subscribed. Do not add a subscriber inside a React page.
4. Keep event names stable. Renaming `kill_switch.activated` without updating listeners drops the alert.
