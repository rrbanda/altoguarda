# Operations and incident response — DRAFT

## Core monitoring
Feed freshness/quality, broker API health, active auth session, order stuck/unknown, protective exit coverage, approval invalidations, reconciliation drift, agent reasoning faults, risk denials, latency and alerts.

## Fail-closed modes
On loss of critical account/market data, expiration of session, unresolved order submission, system time skew, policy service failure or kill switch: disable **new exposure**; do not silently cancel existing protective orders. Notify operator clearly and show recovery steps.

## Incidents
- Unknown order state: get broker order list and fills; reconcile by client/broker IDs; only then decide follow-on action.
- Position mismatch: block entry, reconcile broker positions, investigate events.
- Unprotected filled position: escalate immediately and apply owner-approved mitigation; never assume protection is active.
- Suspected key exposure: halt new entries, revoke/rotate secrets, inspect broker order history and audit logs.
- Incorrect paper/live routing: immediately stop live capability, review all broker state and credential scope.

## Release management
Maintain versioned strategy and policy snapshots, feature flags with server-side authorization, immutable change log, documented rollback, supervised live enablement and staged capital limits. Never restore old positions by replaying local write events.
