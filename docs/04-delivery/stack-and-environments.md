# Stack, environments and deployment decisions — READY (DEC-09, DEC-10 approved 2026-10-31)

## Recommended shape (provisional, no code authorized)
- Python service(s) for indicators, strategy evaluation, policy, account/execution contracts.
- Agent orchestrator (LangGraph **candidate**, not yet decided) isolated from broker write permissions.
- Durable relational store plus append-only audit/event semantics; secure storage for market history.
- Web dashboard + server-side auth/approval boundary.
- Observability with trace IDs, secret redaction and broker event correlation.

## Environments
`local-offline` (fixtures, no API keys), `integration-paper` (paper credentials only), `staging-paper` (broker paper), `production-live` (distinct host/service identity/secret boundary and owner-controlled access).

## Deployment requirements
Defined IaC plan; narrow network egress; secret manager; backup/recovery policy; provider rate limits; licensing and cost budgets; deployment rollback and operations ownership.

## Decisions resolved
Hosting (VPS + Docker Compose), identity (single operator, SSH + Vault),
database (PostgreSQL 16), cache (Redis 7), runtime (Python 3.12 + Hermes +
FastAPI), broker (IBKR Web API / Schwab Trader API), secrets (HashiCorp Vault). See DEC-09 and
DEC-10 in `open-decisions.md`. UI, observed SLOs, and disaster recovery
bounds to be specified during M3 implementation.
