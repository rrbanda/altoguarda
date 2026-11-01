"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { MarketMoversResult } from "@/lib/broker/types";

export function useMarketMovers(marketType: string = "stocks") {
  return useSWR<MarketMoversResult>(
    `/api/market/movers?market_type=${marketType}`,
    fetcher,
    {
      refreshInterval: 60_000,
      revalidateOnFocus: true,
      dedupingInterval: 30_000,
    }
  );
}
