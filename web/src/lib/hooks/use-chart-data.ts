"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { CandleData } from "@/components/ui/PriceChart";

interface BarsResponse {
  symbol: string;
  bars: Array<{
    t: string;
    o: number;
    h: number;
    l: number;
    c: number;
    v: number;
  }>;
  count: number;
}

export function useChartData(symbol: string | null, days = 90) {
  // Alpaca requires a start date — compute from days param
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - Math.ceil(days * 1.5)); // 1.5x for weekends/holidays
  const start = startDate.toISOString().split("T")[0];

  const swr = useSWR<BarsResponse>(
    symbol ? `/api/market/bars/${symbol}?timeframe=1D&limit=${days}&start=${start}` : null,
    fetcher,
    { revalidateOnFocus: false }
  );

  const candles: CandleData[] = (swr.data?.bars ?? []).map((b) => ({
    time: b.t.split("T")[0], // "YYYY-MM-DD"
    open: b.o,
    high: b.h,
    low: b.l,
    close: b.c,
    volume: b.v,
  }));

  return {
    candles,
    isLoading: swr.isLoading,
    error: swr.error,
  };
}
