---
name: be-backend
description: >
  Change the Altoguarda Next.js backend. Use before editing web/src/app/api,
  web/src/lib/services, web/src/lib/broker, web/src/db, or an external
  integration. Points at one skill per integration and domain.
---

# Backend development

This is a coding-agent skill. It is not a Hermes trading skill. UI work stays in `ui-ux`. When a product skill and this code disagree, the code in `web/src` wins for implementation, and an accepted ADR wins over both for safety rules.

## Rules for every backend change

1. Name the requirement (AR-F01 through AR-F16, or say the issue has none).
2. Open the domain skill below. Read the service before adding a route.
3. New routes call `requireAuth` from `web/src/lib/api/auth-guard.ts`. A few existing routes do not. `be-auth` lists them. Do not trust the browser mode flag. Execution mode is `TRADING_MODE` via `getServerTradingMode`.
4. Do not log secrets, full account ids, API keys, or passphrase hashes.
5. Do not add a broker call that submits an order outside `order-service` and the write-ahead log.
6. Fail closed. A missing quote, a down broker, or an unknown order state blocks new exposure. It does not guess a fill.
7. Handoff lists the requirement, files, and the negative path you checked (auth failure, broker error, stale data).

Next.js is the version in `web/package.json`. Read `web/AGENTS.md` before using a route API.

## Catalog

| Integration or domain | Skill |
|-----------------------|--------|
| Passphrase, GitHub OAuth, agent API key | `be-auth` |
| PostgreSQL and Drizzle | `be-postgres` |
| Redis | `be-redis` |
| Broker interface and factory | `be-broker` |
| Alpaca REST and websocket | `be-alpaca` |
| IBKR Client Portal | `be-ibkr` |
| Hermes chat API and Hermes dashboard | `be-hermes` |
| Orders, brackets, write-ahead log | `be-orders` |
| Proposals and approval | `be-proposals` |
| Risk engine and trading gate | `be-risk` |
| Discover scan and pipeline | `be-discover` |
| Analysis runs | `be-analysis` |
| Reconciliation | `be-reconcile` |
| In-process intervals | `be-jobs` |
| Audit hash chain | `be-audit` |
| Quotes, bars, clock, regime, news | `be-market` |
| Alerts and watchlist evaluation | `be-alerts` |
| Settlement and reflections | `be-settlement` |
| Health checks | `be-health` |
| Briefings written by the agent | `be-briefings` |
| Performance stats from closed positions | `be-performance` |
| Journal entries | `be-journal` |
| Account, positions, activities | `be-portfolio` |
| Mode, bot mode, config, kill switch | `be-settings` |
| In-process events and Postgres NOTIFY | `be-events` |

There is no Schwab client in this repo. There is no momentum-mcp client in `web/src`. The web app asks Hermes to use those tools. Do not add a direct MCP socket from a route unless the issue says so.

Background work starts from `web/src/instrumentation.ts`, which calls `initBackgroundJobs` only when `NEXT_RUNTIME` is `nodejs`.
