# Quality and promotion gates — DRAFT

## Gate 0 — Product design (prior to implementation)
[ ] Owner selects broker, market data, account model, strategy, risk settings, hosting and deployment model.
[ ] PRD, ADRs, user journeys, contracts and acceptance specs marked APPROVED with version/date.
[ ] Legal/regulatory/account eligibility questions are documented and resolved before any broker activation.
[ ] Coding agent tool permissions and repository branch protection configured.

## Gate 1 — Implementation PR
[ ] Requirement IDs, scenario tests and independent review.
[ ] Static typing/lint, deterministic unit tests, injection/secret/dependency scans.
[ ] No hardcoded live credentials or dangerous mode defaults.
[ ] Failure/negative test matrix and docs updates complete.

## Gate 2 — Paper broker integration
[ ] Auth works against segregated PAPER account.
[ ] Submit/cancel/reconcile with actual broker paper order IDs.
[ ] Partial fill, reject, timeout, restart, stale data, invalid approval, unknown state and protective exit tests pass.
[ ] Demo distinguishes simulated broker results and historical replay.

## Gate 3 — Limited live enablement
[ ] Owner signs explicit risk/approval rules and accepted broker limitations.
[ ] Secret management, no-withdrawal scopes where available, kill switch, monitoring and incident procedures verified.
[ ] Independent security, risk and operational review; no unresolved critical/high findings.
[ ] Operator intentionally authorizes LIVE mode and bounded initial account/notional exposure.
[ ] Live order confirmation/reconciliation successfully proven with a controlled approved test trade; no implied profitability.

## Gate 4 — Expansion
[ ] Strategy validated by predeclared performance/risk criteria with adequate sample.
[ ] Regression, out-of-sample and slippage/degradation reviews completed.
[ ] Changes to order authority, limits, instrument scope or autonomy require a new owner approval and ADR.
