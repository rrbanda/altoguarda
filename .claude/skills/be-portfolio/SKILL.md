---
name: be-portfolio
description: >
  Change account, position, history, activity, and broker-config routes.
  Use for /api/portfolio and /api/activities. Reads go through getBroker.
  Close and account-config writes already exist and skip proposals.
---

# Portfolio and activities

Routes under `web/src/app/api/portfolio/` and `web/src/app/api/activities/route.ts`. All of these call `requireAuth`.

## Reads

`GET /api/portfolio/account` loads `getAccount` and `getBalances`. The JSON `accountId` is the last four characters. `mode` here is the adapter's account mode (`be-broker`), which can differ from `TRADING_MODE`. Broker failures return 502.

`GET /api/portfolio/positions` returns broker positions. The overview page then applies display defaults for a missing setup, stop, or target (`ui-overview`). This route does not invent those prices.

`GET /api/portfolio/history` calls `getPortfolioHistory` and returns 501 when the adapter has no such method. `GET /api/activities` does the same for `getAccountActivities`. Query params match `PortfolioHistoryParams` and `AccountActivityParams` in `web/src/lib/broker/types.ts`.

`GET /api/corporate-actions` requires `symbols` and calls `getCorporateActions`, or returns 501. It does not change local position quantities.

## Writes that skip proposals

`POST /api/portfolio/positions/close` closes one symbol, or `*` through `closeAllPositions`. `PATCH /api/portfolio/config` forwards the JSON body to `updateAccountConfig` and returns 501 when the adapter has no such method. That payload is the broker account configuration. It is not `config_snapshots` and not `DEFAULT_RISK_CONFIG` (`be-settings`).

Do not add withdrawal, transfer, or margin fields. AGENTS.md forbids those unless a separate approval exists. Do not add a second close route. A normal exit still goes through `be-proposals` and `be-orders`.
