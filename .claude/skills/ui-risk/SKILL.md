---
name: ui-risk
description: >
  Change the risk monitor at /risk. Use for circuit breakers, regime, heat,
  and concentration. Requirement AR-F07. The page displays the risk API.
  It does not change limits.
---

# Risk UI

Route `/risk`. Page `web/src/app/(dashboard)/risk/page.tsx`. It reuses `CircuitBreakers` and `RegimeCard` from `components/overview/`. Data is `useRisk`, `usePositions`, and `useAccount`. Requirement AR-F07.

## Procedure

1. Map breakers with `mapCircuitBreakers` and regime with `mapRegime` before passing them to the shared cards. The overview Risk tab uses its own mapping. A visual change to `CircuitBreakers` appears in both places. A data-mapping change here does not.
2. Loading is `RiskLoadingSkeleton`. Error and empty risk payloads use `EmptyState`. Do not draw green breakers when the request failed.
3. Breaker status is the API value: OK, WARNING, TRIGGERED, or whatever the mapper passes through. Do not recompute daily loss or drawdown in the page.
4. This page has no form for heat, position count, or drawdown limits. Those values are displayed. Changing a limit is a risk-policy change, not a UI task. Stop and cite DEC-06.
5. Profit and loss colors encode breaker pressure and P&L. They do not mean a new trade is allowed. The allow or block decision stays on the server risk gate.

## Files

`risk/page.tsx`, `components/overview/CircuitBreakers.tsx`, `RegimeCard.tsx`, `use-risk.ts`.
