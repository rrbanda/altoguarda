# ADR-0002: Strict paper/live isolation
**Status:** ACCEPTED  
**Date:** 2026-10-31  
**Resolved by:** DEC-01 (IBKR paper/live ports, Schwab live-only), DEC-03 (account model),
DEC-09 (Vault secret namespacing)

## Decision
Use one strategy/approval/risk domain model but independent environment identifiers, broker credentials, account IDs, secret scopes, execution deployment permissions, audit namespaces and dashboard indicators. DEFAULT mode PAPER/DISABLED. LIVE enablement requires separate owner/operator authorization.

## Consequences
Same user journey can be demonstrated without a second trading product; guard against environment mixing. Paper fills are simulated and not evidence of achievable live fills.
