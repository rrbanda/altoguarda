---
name: be-ibkr
description: >
  Change the Interactive Brokers Client Portal integration. Use for
  IBKRAdapter, conid resolution, and the IBKR rate limiter. Gateway URL and
  account id come from env. Paper is inferred from the account, not from a URL.
---

# IBKR

`web/src/lib/broker/ibkr-adapter.ts` talks to the local Client Portal gateway at `IBKR_GATEWAY_URL` for `IBKR_ACCOUNT_ID`. It is used only when Alpaca keys are absent (`be-broker`).

`getAccount` marks PAPER when the account id starts with `D` or the account type contains `paper`. Otherwise it marks LIVE. There is no constructor check against `TRADING_MODE`. Do not copy the Alpaca URL throw onto a string compare that does not exist. If you add an isolation check, compare the derived account mode to `TRADING_MODE` and fail closed when the env is PAPER and the account is not paper.

`web/src/lib/broker/conid-resolver.ts` resolves symbols to IBKR contract ids. Cache the conid. Do not call the search endpoint on every quote tick.

`web/src/lib/broker/rate-limiter.ts` is a token bucket defaulting to 40 requests per second and a burst of 10. The file comment says IBKR allows about 50 per second. Wait in the queue. Do not drop overflow on the floor and report success.

The adapter handles the confirmation-reply flow, partial fills on bracket children, and a dead gateway. A gateway restart is an error, not an empty position list. Empty positions from a failed request must throw so reconciliation cannot zero the book.

No Schwab calls belong in this file.
