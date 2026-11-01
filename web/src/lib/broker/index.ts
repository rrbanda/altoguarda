/**
 * Broker adapter factory — singleton instance
 *
 * Auto-detects which broker to use from environment variables:
 *   - ALPACA_KEY_ID + ALPACA_SECRET_KEY → Alpaca adapter
 *   - IBKR_GATEWAY_URL + IBKR_ACCOUNT_ID → IBKR adapter
 *
 * Returns the same adapter instance across all API routes (HMR-safe).
 */

import type { BrokerAdapter } from "./types";
import { AlpacaAdapter } from "./alpaca-adapter";
import { IBKRAdapter } from "./ibkr-adapter";

export type { BrokerAdapter } from "./types";
export type {
  BrokerAccount,
  BrokerBalances,
  BrokerPosition,
  BrokerOrder,
  BrokerQuote,
  BrokerFill,
  SubmitOrderPayload,
  SubmitBracketPayload,
  SubmitOrderResult,
  InstrumentInfo,
  SessionHealth,
  PortfolioHistory,
  PortfolioHistoryParams,
  AccountActivity,
  AccountActivityParams,
  MarketClock,
  MarketCalendarDay,
  CorporateAction,
  MarketMover,
  MarketMoversResult,
  MostActiveStock,
  NewsArticle,
  Bar,
  HistoricalBarsParams,
  TradeUpdate,
  TradeUpdateHandler,
} from "./types";

const globalForBroker = globalThis as unknown as {
  brokerAdapter: BrokerAdapter | undefined;
};

export function getBroker(): BrokerAdapter {
  if (!globalForBroker.brokerAdapter) {
    globalForBroker.brokerAdapter = createAdapter();
  }
  return globalForBroker.brokerAdapter;
}

function createAdapter(): BrokerAdapter {
  // Prefer Alpaca if configured
  const alpacaKey = process.env.ALPACA_KEY_ID;
  const alpacaSecret = process.env.ALPACA_SECRET_KEY;
  const alpacaUrl = process.env.ALPACA_TRADING_URL ?? "https://paper-api.alpaca.markets/v2";

  if (alpacaKey && alpacaSecret) {
    const mode = alpacaUrl.includes("paper-api") ? "paper" : "live";
    console.log(`[broker] Using Alpaca adapter (${mode})`);
    return new AlpacaAdapter({
      tradingUrl: alpacaUrl,
      keyId: alpacaKey,
      secretKey: alpacaSecret,
    });
  }

  // Fall back to IBKR
  const ibkrUrl = process.env.IBKR_GATEWAY_URL;
  const ibkrAccount = process.env.IBKR_ACCOUNT_ID;

  if (ibkrUrl && ibkrAccount) {
    console.log("[broker] Using IBKR adapter");
    return new IBKRAdapter({
      gatewayUrl: ibkrUrl,
      accountId: ibkrAccount,
    });
  }

  throw new Error(
    "No broker configured. Set ALPACA_KEY_ID + ALPACA_SECRET_KEY, or IBKR_GATEWAY_URL + IBKR_ACCOUNT_ID in .env.local"
  );
}
