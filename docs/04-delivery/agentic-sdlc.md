# Agent-driven software development (SDLC) — DRAFT

## Operating model
The repository is the durable source of requirements, policies, architecture, contracts, skills, evaluation and proof. Coding agents start only with a bounded issue and its approved dependencies. Agents never self-authorize changes to live risk or deploy production orders.

## Pipeline
1. **Product agent** reads PRD/decisions, drafts one user story, ID, user outcome and BDD acceptance.
2. **Architect agent** writes design impact, trust boundary, interface changes and ADR for non-trivial choices.
3. **Quant/risk reviewer** checks strategy math, data quality, portfolio exposure and failure conditions.
4. **Security reviewer** checks permissions, secrets, untrusted inputs and audit controls.
5. **Implementation agent** makes minimal scoped changes in a branch, adds tests and updates docs.
6. **QA agent** independently generates/executes contract and negative tests tied to requirements.
7. **PR reviewer** checks diff against accepted spec, tests, policy and dependency boundaries.
8. **Human owner** approves any safety-critical change and controls merge/deployment of live-enabled functionality.
9. **Release agent** produces evidence, changelog, rollback plan; never releases live without owner approval.

## Definition of ready for each coding issue
Approved requirement and exact acceptance criteria; clear contracts/dependencies; decision/ADR status approved; ownership and permissions; test oracle; measurable completion; known non-goals; suitable fixtures with no live credentials.

## Definition of done for each PR
Tests pass and evidence attached; negative paths verified; security/risk review complete as required; docs/contracts/specs versioned; no secrets; rollback notes; PR review independent of implementer; human merge per policy.

## Agents vs skills vs tools
- Development agent = specialized contributor role (PM/Architect/Dev/QA/Reviewer).
- Development skill = reusable instructions (`SKILL.md`) describing how to do a task consistently. Copies live in `.agents/skills/` (Cursor / Codex) and `.claude/skills/` (Claude Code) and must stay identical.
- Runtime trading agent = product agent that reasons over market signals and proposes trade actions. Its procedures are `product-skills/`, not the development skills.
- Tools/MCP = interfaces to external systems; they do not confer approval authority.

## UI implementation
A coding agent changing `web/src` UI starts at `.agents/skills/ui-ux/SKILL.md` (same file under `.claude/skills/ui-ux/`). That skill is the as-built UI procedure and the index of one skill per screen (`ui-overview`, `ui-discover`, `ui-analysis`, `ui-watchlist`, `ui-proposals`, `ui-orders`, `ui-positions`, `ui-performance`, `ui-reflections`, `ui-risk`, `ui-health`, `ui-alerts`, `ui-briefings`, `ui-audit`, `ui-settings`, `ui-chat`, `ui-login`) plus `ui-charts`, `ui-feedback`, `ui-accessibility`, and `ui-motion`. `web-ui-shell` and `web-ui-surfaces` record the shell and the route map. `product-skills/dashboard/` is the trading-agent UI brief and is not the source of truth when it disagrees with `web/src`.

A coding agent changing `web/src/app/api`, `web/src/lib`, `web/src/db`, or a broker client starts at `.agents/skills/be-backend/SKILL.md` (mirrored under `.claude/skills/be-backend/`). That skill indexes one procedure per integration and domain: `be-auth`, `be-postgres`, `be-redis`, `be-broker`, `be-alpaca`, `be-ibkr`, `be-hermes`, `be-orders`, `be-proposals`, `be-risk`, `be-discover`, `be-analysis`, `be-reconcile`, `be-jobs`, `be-audit`, `be-market`, `be-alerts`, `be-settlement`, `be-health`, `be-briefings`, `be-performance`, `be-journal`, `be-portfolio`, `be-settings`, and `be-events`. There is no Schwab client and no momentum-mcp client in `web/src`. Hermes is asked to use momentum-mcp. `web/src` wins over a product skill when they disagree about how a route behaves.

One change still follows the pipeline above: one requirement id, the current service, tests that already exist for that behavior, and browser verification when the change is visible in the UI.

## Durable handoff
Each task records evidence in issue/PR and repo docs; no dependence on memory in previous chat sessions. Do not assume a coding agent shares private context with other agents.

## First-run agent checklist
See `docs/04-delivery/agent-bootstrap.md` and `specs/AR-000-readiness.md` for the mandatory no-code readiness task.
