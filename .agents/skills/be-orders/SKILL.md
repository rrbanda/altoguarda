---
name: be-orders
description: >
  Change order submission, brackets, the write-ahead log, and the order state
  machine. Use for order-service, order-wal, and order-state-machine.
  Requirements AR-F09, AR-F10, and AR-F11. Write the WAL before the broker call.
---

# Orders

`web/src/lib/services/order-service.ts` submits brackets. `order-wal.ts` has `writeWalIntent` (`SUBMIT`, `CANCEL`, `REPLACE`) and `writeWalResponse`. `order-state-machine.ts` is `transitionOrder`. Routes under `web/src/app/api/orders/` read state. They are not a second submit path.

## Procedure

1. Insert the WAL intent with the client order id and payload.
2. Call `getBroker()` to submit.
3. Write the broker response, including the broker order id when one exists.
4. On timeout or throw after the call might have reached the broker, leave the WAL open. Reconciliation replays `getOrphanedEntries`. Do not submit a second order with a new client id to "retry".
5. Persist `mode` from `TRADING_MODE` (default `PAPER` in the proposal service). Do not persist the header badge.
6. A bracket is entry plus protective stop plus target. `POST /api/settings/kill-switch` selects rows with `bracketRole` `ENTRY` and status `PENDING_NEW` or `SUBMITTED`, then calls `broker.cancelOrder` directly. That path is best-effort and does not use `cancelOrder` in this service. It leaves `STOP_LOSS` and `TAKE_PROFIT`. Body `liquidate_all: true` also calls `broker.closeAllPositions`. `POST /api/portfolio/positions/close` can close one symbol or `*` for all, and it also calls the broker without a proposal. Those routes already exist. Do not add another close path, and do not route a normal cancel around `cancelOrder` in this file.
7. Status values the orders UI knows: `PENDING_NEW`, `SUBMITTED`, `ACKNOWLEDGED`, `PARTIALLY_FILLED`, `FILLED`, `CANCELLED`, `REJECTED`, `EXPIRED`, `FAILED`. Transition through the state machine. Do not jump a row to `FILLED` because the request returned 200.

`POST /api/portfolio/positions/close` is a close path. Read it before changing exit behavior. Discretionary exit still belongs behind a proposal unless the order is an already-approved protective child.
