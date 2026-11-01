"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { PortfolioHistory } from "@/lib/broker/types";

interface UsePortfolioHistoryParams {
  period?: string;
  timeframe?: string;
  enabled?: boolean;
}

export function usePortfolioHistory(params: UsePortfolioHistoryParams = {}) {
  const { period = "1M", timeframe = "1D", enabled = true } = params;
  const qs = new URLSearchParams({ period, timeframe });

  return useSWR<PortfolioHistory>(
    enabled ? `/api/portfolio/history?${qs.toString()}` : null,
    fetcher,
    {
      refreshInterval: 60_000,
      revalidateOnFocus: true,
      dedupingInterval: 30_000,
    }
  );
}
