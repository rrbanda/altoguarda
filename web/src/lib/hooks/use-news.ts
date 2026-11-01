"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { NewsArticle } from "@/lib/broker/types";

interface NewsResponse {
  news: NewsArticle[];
  count: number;
}

interface UseNewsParams {
  symbols?: string;
  limit?: number;
  enabled?: boolean;
}

export function useNews(params: UseNewsParams = {}) {
  const { symbols, limit = 20, enabled = true } = params;
  const qs = new URLSearchParams();
  qs.set("limit", String(limit));
  if (symbols) qs.set("symbols", symbols);

  return useSWR<NewsResponse>(
    enabled ? `/api/market/news?${qs.toString()}` : null,
    fetcher,
    {
      refreshInterval: 120_000, // 2 min
      revalidateOnFocus: true,
      dedupingInterval: 60_000,
    }
  );
}
