---
name: be-broker
description: >
  Change the broker adapter boundary. Use for BrokerAdapter, getBroker, and
  choosing Alpaca or IBKR from env. Schwab is not implemented. Routes must
  not call a broker SDK directly.
---

# Broker boundary

`web/src/lib/broker/types.ts` is the contract. `getBroker` in `web/src/lib/broker/index.ts` returns one process-wide adapter.

Selection:

1. If `ALPACA_KEY_ID` and `ALPACA_SECRET_KEY` are set, construct `AlpacaAdapter` with `ALPACA_TRADING_URL` or `https://paper-api.alpaca.markets/v2`.
2. Else if `IBKR_GATEWAY_URL` and `IBKR_ACCOUNT_ID` are set, construct `IBKRAdapter`.
3. Else throw. There is no silent paper simulator.

Alpaca wins when both are configured. Do not add a third branch for Schwab here. ADR-0004 names Schwab as a future live broker. There is no client.

`getBroker` caches on `globalThis`. Tests that need a different adapter must reset that cache. Routes and services call `getBroker()`. They do not import `AlpacaAdapter` except the factory and the Alpaca skill's files.

Account `mode` on `BrokerAccount` is derived inside the adapter (URL for Alpaca, account id or type for IBKR). It can disagree with `TRADING_MODE`. Submission still records `process.env.TRADING_MODE`. See `be-alpaca` for the live-URL guard.

The interface includes account, positions, orders, brackets, quotes, bars, clock, movers, news, and activities. If you add a method, add it to the type and both adapters, or the factory cast will lie.
