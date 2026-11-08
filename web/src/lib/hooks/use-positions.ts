"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface PositionData {
  symbol: string;
  companyName: string;
  quantity: number;
  avgEntryPrice: number;
  currentPrice: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
}

interface PositionsResponse {
  positions: PositionData[];
  count: number;
  lastUpdated: string;
}

export function usePositions() {
  return useSWR<PositionsResponse>("/api/portfolio/positions", fetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: false,
    dedupingInterval: 15_000,
    errorRetryInterval: 30_000,
    errorRetryCount: 3,
    keepPreviousData: true,
  });
}
