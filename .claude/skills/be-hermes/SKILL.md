---
name: be-hermes
description: >
  Change how the web app calls Hermes. Use for HERMES_API_URL chat completions,
  the dashboard client, analysis triggers, discover enrichment, regime, and
  settlement reflections. The web app does not host momentum-mcp.
---

# Hermes

Two different clients. Do not mix their env vars.

## OpenAI-compatible API

`HERMES_API_URL`, `HERMES_API_KEY`, `HERMES_MODEL` (default `altoguarda-paper`), `HERMES_TIMEOUT_MS` (chat default 120000).

Call sites read the env inside the request, not at import:

- `web/src/app/api/chat/route.ts` streams chat. Rate limit `CHAT_RATE_LIMIT_MAX` (30) per `CHAT_RATE_LIMIT_WINDOW_MS` (60000). If the URL is empty, the route returns an offline message that tells the operator to set it. The system prompt embeds `TRADING_MODE` and says trades need human approval.
- `web/src/app/api/analysis/trigger/route.ts` starts analysis. Missing URL or key returns a configuration error. The prompt tells the model to use momentum-mcp and not to POST proposals.
- `web/src/app/api/discover/scan/route.ts` and `candidate-enrichment.ts` ask Hermes to enrich one name. The prompt says SEPA stays with the web orchestrator.
- `web/src/lib/services/candidate-trade-plan.ts` may call Hermes for plan text.
- `web/src/app/api/market/regime/route.ts` calls Hermes only when `REGIME_USE_AGENT=1`. Otherwise the local classifier runs.
- `settlement-service.ts` can ask Hermes to write a reflection.

momentum-mcp is a tool on the Hermes side. This repo has no MCP client under `web/src`. Do not add one in a route.

## Dashboard API

`web/src/lib/hermes-client.ts` uses `HERMES_DASHBOARD_URL`, `HERMES_AUTH_PROVIDER` (default `basic`), `HERMES_AUTH_USERNAME` (default `admin`), `HERMES_AUTH_PASSWORD`. It logs in for a `hermes_session_at` cookie and caches it about 50 minutes. `guest` provider uses `/auth/guest-login` and falls back to an empty token. Exports are `hermesGet`, `hermesPost`, `hermesPatch`, and `hermesDelete`. Thread routes under `web/src/app/api/threads/` proxy `/api/sessions`. A non-OK list response becomes `{ threads: [] }`. `GET /api/agent-status` reads `HERMES_DASHBOARD_URL` and caches the payload for 15 seconds. Chat, threads, and agent-status do not call `requireAuth` (`be-auth`).

Chat rate limiting is the in-memory window in `web/src/lib/rate-limit.ts`, keyed by `clientAddress`. It is not Redis.

Do not send broker keys to either Hermes. Do not let a Hermes response approve an order. Approval stays on `be-proposals`.
