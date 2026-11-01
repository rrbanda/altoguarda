"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { MarketClock } from "@/lib/broker/types";

export function useMarketClock() {
  return useSWR<MarketClock>("/api/market/clock", fetcher, {
    refreshInterval: 60_000,
    revalidateOnFocus: true,
    dedupingInterval: 15_000,
  });
}
