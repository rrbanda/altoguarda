---
name: be-settings
description: >
  Change server settings routes. Use for /api/settings mode, bot-mode, config,
  and kill-switch. Mode and bot mode are read from the environment. There is
  no route that writes TRADING_MODE.
---

# Settings API

## Mode

`GET /api/settings/mode` returns `process.env.TRADING_MODE` or `PAPER`, the broker name (`alpaca` when both Alpaca keys are set, otherwise `ibkr`), and the account id masked to the last four characters (`ALPACA_KEY_ID` or `IBKR_ACCOUNT_ID`). `serverControlled` is true. There is no POST. Do not add one. The browser badge does not call this route to switch accounts (`web-ui-shell`).

This string is not always what `getServerTradingMode` returns. That function maps every value other than `LIVE` to `PAPER`, including `DISABLED` and an empty value. Order and draft-plan code uses `getServerTradingMode`. This GET returns the raw env. Do not collapse them in the route unless the issue says the settings payload must match the gate.

## Bot mode

`GET /api/settings/bot-mode` sets `botModeEnabled` only when the raw mode is `PAPER` and `PAPER_AUTO_APPROVE` is the string `true`. Live is always disabled. There is no POST. The approve route enforces the same pair (`be-auth`).

## Strategy config

`GET /api/settings/config` returns `getLatestConfig` and `listConfigVersions` from `config-reader.ts`. No snapshot falls back to `DEFAULT_RISK_CONFIG` in `risk-engine.ts` with version `default` and hash `none`. A snapshot is parsed and merged over those defaults. There is no write route. Changing a limit is DEC-06 and needs an owner decision (`be-risk`). Broker account config is `PATCH /api/portfolio/config` (`be-portfolio`), a different object.

## Kill switch

`POST /api/settings/kill-switch` with `action: "deactivate"` calls `openTradingGate`. Any other action calls `activateKillSwitch`, then cancels entry orders as described in `be-orders`. `GET` returns `isTradingAllowed`. Deactivate is an operator action. A proposal retry must not call it.
