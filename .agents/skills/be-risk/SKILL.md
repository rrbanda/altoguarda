---
name: be-risk
description: >
  Change deterministic risk checks and the trading gate. Use for risk-engine.ts,
  trading-gate.ts, and the /api/risk route. Requirement AR-F07. The model must
  not override a block.
---

# Risk

`web/src/lib/services/risk-engine.ts`.

`evaluateRiskGate` returns ALLOW or BLOCK with reasons. Inputs are proposal dollar risk, equity, current heat, regime, position count, concentration map, symbol, and optional config. Blocks when heat after the trade exceeds the regime heat limit, position count is at the max, or the symbol already has exposure. It does not check `DISABLED`, market hours, daily loss, drawdown, a missing stop, or reward-to-risk. Those appear on circuit breakers or nowhere.

`evaluateCircuitBreakers` reports Daily Loss, Drawdown, Portfolio Heat, and Position Count as OK, WARNING at 75% of the limit, or TRIGGERED. `GET /api/risk` should keep using this function rather than reimplementing the math.

`getHeatLimit` depends on regime. Do not hardcode a single heat number in a route.

## Trading gate

`trading-gate.ts`: `isTradingAllowed`, `openTradingGate`, `activateKillSwitch` via the kill-switch route. Redis keys `trading:gate` and `trading:gate_reason`. A Redis error means not allowed. `POST /api/settings/kill-switch` activates the gate, cancels ENTRY orders in `PENDING_NEW` or `SUBMITTED`, and leaves protective orders. Deactivate calls `openTradingGate`. That is an operator action. Do not call it from a proposal retry.

Limits are DEC-06 and `config-reader.ts`. A UI or Hermes payload must not write new limits. Changing a number is an owner decision.
