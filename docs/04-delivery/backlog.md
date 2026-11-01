# Traceable backlog — DRAFT

## Milestone M0 — design readiness (NO app code)
- AR-000: Approve PRD and user journeys, personas, launch scope.
- AR-001: Select brokerage and validate paper/live eligibility and order constraints (DEC-01/03/07).
- AR-002: Choose market data licensing, freshness and provider (DEC-02/11).
- AR-003: Specify exactly one trading strategy and objective validation gates (DEC-04/05/15).
- AR-004: Approve quantitative portfolio risk limits and exit authorization (DEC-06/07/08).
- AR-005: Approve architecture, runtime trust boundary and threat model (DEC-09/10/14).
- AR-006: Resolve jurisdiction/account/legal implications (DEC-12).
- AR-007: Sign off UX, notifications, acceptance matrix and quality gates (DEC-13).

## Milestone M1 — intelligence and control
- AR-101: Typed market ingestion and quality/freshness gate -> AR-F01/02.
- AR-102: Deterministic strategy engine and strategy registry -> AR-F03/04.
- AR-103: Provenance-grounded research and ranking -> AR-F04/05/14.
- AR-104: Proposal/risk service with safety invariants -> AR-F06/07.
- AR-105: Authenticated approval service and immutable event log -> AR-F08.

## Milestone M2 — broker execution and positions
- AR-201: Paper broker adapter lifecycle and reconciliation -> AR-F09.
- AR-202: Broker authoritative portfolio/risk snapshot -> AR-F11/12.
- AR-203: Live gateway under explicit owner approval -> AR-F10.
- AR-204: Protective exit/partial fill and recoverable failure handling -> AR-F11.

## Milestone M3 — experience and evaluation
- AR-301: Dashboard and alerts -> AR-F12/13/14.
- AR-302: Historical replay, strategy tests and evidence reporting -> AR-F15/16.
- AR-303: Demo package and operator runbooks -> AR-F16.

## Prioritization rule
No M1/M2 coding story may start until relevant M0 dependencies are approved and tests are specifiable. Story-level requirements and scenarios live in `specs/`.
