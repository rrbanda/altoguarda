/**
 * SWR hooks for market quotes
 *
 * useQuote(symbol) — single symbol, refreshes every 10s
 * useQuotes(symbols) — batch, refreshes every 10s
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { BrokerQuote } from "@/lib/broker/types";

export function useQuote(symbol: string | null) {
  return useSWR<BrokerQuote>(
    symbol ? `/api/quotes/${symbol.toUpperCase()}` : null,
    fetcher,
    { refreshInterval: 10_000 }
  );
}

export function useQuotes(symbols: string[]) {
  const key =
    symbols.length > 0
      ? `/api/quotes?symbols=${symbols.map((s) => s.toUpperCase()).join(",")}`
      : null;

  return useSWR<{ quotes: BrokerQuote[] }>(key, fetcher, {
    refreshInterval: 10_000,
  });
}
