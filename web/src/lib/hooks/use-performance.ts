/**
 * SWR hooks for performance metrics
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export function usePerformanceStats() {
  return useSWR("/api/performance/stats", fetcher, {
    refreshInterval: 60_000,
  });
}

export function useTradeResults(limit?: number) {
  const params = limit ? `?limit=${limit}` : "";
  return useSWR(`/api/performance/trades${params}`, fetcher, {
    refreshInterval: 60_000,
  });
}
