"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export function useAlphaStats() {
  return useSWR("/api/performance/alpha", fetcher, {
    refreshInterval: 60_000,
  });
}
