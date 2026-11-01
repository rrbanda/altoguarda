/**
 * SWR hook for watchlist
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface WatchlistResponse {
  watchlist: Record<string, unknown>[];
}

export function useWatchlist() {
  return useSWR<WatchlistResponse>("/api/watchlist", fetcher, { refreshInterval: 15_000 });
}
