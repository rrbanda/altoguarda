import type { CircuitBreaker } from "@/types/trading";

export const mockCircuitBreakers: CircuitBreaker[] = [
  {
    name: "daily_pnl",
    label: "Daily P&L",
    currentValue: -0.19,
    threshold: -2.0,
    unit: "%",
    status: "OK",
  },
  {
    name: "drawdown",
    label: "Drawdown",
    currentValue: -1.2,
    threshold: -6.0,
    unit: "%",
    status: "OK",
  },
  {
    name: "portfolio_heat",
    label: "Portfolio Heat",
    currentValue: 1.8,
    threshold: 2.0,
    unit: "%",
    status: "WARNING",
  },
  {
    name: "open_positions",
    label: "Open Positions",
    currentValue: 3,
    threshold: 6,
    unit: "",
    status: "OK",
  },
];
