"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { Bar } from "@/lib/broker/types";

interface BarsResponse {
  symbol: string;
  bars: Bar[];
  count: number;
}

interface UseHistoricalBarsParams {
  symbol: string;
  timeframe?: string;
  limit?: number;
  enabled?: boolean;
}

export function useHistoricalBars(params: UseHistoricalBarsParams) {
  const { symbol, timeframe = "1D", limit = 90, enabled = true } = params;
  const qs = new URLSearchParams({ timeframe, limit: String(limit), sort: "asc" });

  return useSWR<BarsResponse>(
    enabled && symbol
      ? `/api/market/bars/${symbol.toUpperCase()}?${qs.toString()}`
      : null,
    fetcher,
    {
      refreshInterval: 60_000,
      revalidateOnFocus: false,
      dedupingInterval: 30_000,
    }
  );
}
