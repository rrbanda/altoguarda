import type { TradingMode } from "@/types/trading";

/** Server-authoritative mode (AGENTS.md #3). UI localStorage is not execution truth. */
export function getServerTradingMode(): TradingMode {
  const raw = (process.env.TRADING_MODE ?? "PAPER").toUpperCase();
  return raw === "LIVE" ? "LIVE" : "PAPER";
}
