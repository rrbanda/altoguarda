# AR-000 — Repository implementation-readiness contract
**Status:** READY — all decisions DEC-01–DEC-15 approved 2026-10-31.

## Story
As the product owner, I want a complete versioned source of truth and development-agent operating model so coding agents can implement bounded changes without inventing critical trading or security requirements.

## Acceptance scenarios
- **Given** an implementation issue, **when** a coding agent starts, **then** it finds linked approved requirements, state/contract definitions, negative tests and dependencies.
- **Given** an unresolved safety-critical product decision, **when** the agent plans implementation, **then** it marks the issue BLOCKED and creates a decision request, not code.
- **Given** a change to live trading logic, **when** proposed for merge, **then** it requires independent risk/security review and human approval.
- **Given** repository skills, **when** validated, **then** all SKILL.md frontmatter is valid and Claude/Codex copies match.
- **Given** paper/live execution mode, **when** documentation is evaluated, **then** isolation, credentials, approval semantics and incident recovery are explicitly defined.

## External prerequisites
Broker account/API eligibility, licensed market data, repo permissions/branch protection, secret infrastructure and legal/tax review remain owner-controlled and cannot be supplied by spec text.
