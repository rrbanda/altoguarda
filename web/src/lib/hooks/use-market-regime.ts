"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export interface RegimeData {
  regime: "RISK_ON" | "MODERATE" | "CAUTIOUS" | "OFF";
  spyChange: number;
  qqqChange: number;
  vix: number;
  breadthAbove200: number;
  breadthAbove50: number;
  sectorLeaders: string[];
  sectorLaggards: string[];
  reasoning: string;
  scanGuidance: string;
  timestamp: string;
  source: "agent" | "fallback";
}

export function useMarketRegime() {
  const swr = useSWR<RegimeData>("/api/market/regime", fetcher, {
    refreshInterval: 5 * 60 * 1000, // 5 min
    revalidateOnFocus: false,
    keepPreviousData: true, // Don't flash null during revalidation
    dedupingInterval: 60_000, // Don't re-fetch within 60s
  });

  return {
    regime: swr.data ?? null,
    // First paint only — never remount the page on background refresh
    isLoading: swr.isLoading && !swr.data,
    error: swr.error,
    mutate: swr.mutate,
  };
}
