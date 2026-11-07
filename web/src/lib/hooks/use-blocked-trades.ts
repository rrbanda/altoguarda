"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export function useBlockedTrades(limit?: number) {
  const params = limit ? `?limit=${limit}` : "";
  return useSWR(`/api/risk/blocked${params}`, fetcher, {
    refreshInterval: 60_000,
  });
}
