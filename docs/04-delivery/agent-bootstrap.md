# Bootstrap instructions for any coding agent

## First invocation (no implementation)
> Read `AGENTS.md`, `docs/README.md`, `docs/00-product/prd.md`, `docs/00-product/open-decisions.md`, `docs/02-architecture/system-architecture.md`, `docs/04-delivery/agentic-sdlc.md` and `docs/04-delivery/quality-gates.md`. Do not write application code. Report which design decisions block implementation, which requirements have executable acceptance criteria, and propose the smallest product/architecture documentation PR. Distinguish approved documents from draft proposals.

## After Gate 0 approval (bounded implementation issue)
> Implement issue `<ISSUE-ID>` only, consulting its linked approved spec and ADRs. Use relevant project skills. For any `web/src` UI change, follow `.agents/skills/ui-ux/SKILL.md` and the as-built maps `web-ui-shell` and `web-ui-surfaces` (mirrored under `.claude/skills/`). For any API, service, database, or broker change, follow `.agents/skills/be-backend/SKILL.md` and the integration skill it names. First supply design impact, negative test plan, and scope. Then make a minimal change in a branch. Do not alter risk policy, production credentials or live authorization unless this issue is expressly owner-approved. Supply test evidence and PR checklist; do not merge.

## Role separation
The implementer cannot be the sole reviewer of a live-execution change. Ask independent agents for quantitative, security and QA reviews; their findings and reviewer evidence must accompany the PR. A model cannot grant itself branch or production permissions.

## Prerequisites external to Git
Repository permissions, identity/SSO, protected branches, required CI checks, approved account/data credentials, budget and hosting infrastructure must be configured by the human operator. Files alone do not enforce security.
