---
name: be-alpaca
description: >
  Change the Alpaca integration. Use for AlpacaAdapter, paper and live hosts,
  the TRADING_MODE URL guard, and the Alpaca websocket. Paper host is
  paper-api.alpaca.markets. Live host is api.alpaca.markets.
---

# Alpaca

`web/src/lib/broker/alpaca-adapter.ts` implements `BrokerAdapter`. Trading REST is `ALPACA_TRADING_URL`. Market data REST is fixed at `https://data.alpaca.markets/v2`. Headers are `APCA-API-KEY-ID` and `APCA-API-SECRET-KEY`.

`deriveMode` returns PAPER when the URL contains `paper-api.alpaca.markets`, LIVE when it contains `api.alpaca.markets`, and PAPER for any other host. The constructor throws if that derived mode is LIVE and `TRADING_MODE` is missing or `PAPER`. It does not throw when `TRADING_MODE=LIVE` and the URL is the paper host. Do not remove the throw. Do not invert it into a client-side check.

Websocket: `web/src/lib/broker/alpaca-websocket.ts`. Paper stream host follows a URL that contains `paper-api`. Auth uses the same key pair. Do not log the secret on auth failure.

## Rules

1. New Alpaca calls go through the adapter, not a route-level `fetch`.
2. Bracket submit still goes through `be-orders` so the write-ahead log runs first.
3. A non-OK response throws. Callers must not treat a thrown submit as a cancel.
4. Do not commit keys. Env names only: `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, `ALPACA_TRADING_URL`.
