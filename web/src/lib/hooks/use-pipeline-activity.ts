"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export interface ActivityEvent {
  id: string;
  type: "scan" | "analysis" | "proposal" | "order" | "reconciliation";
  timestamp: string;
  status: string;
  symbol?: string;
  detail: string;
  metadata?: Record<string, unknown>;
}

interface ActivityResponse {
  events: ActivityEvent[];
  counts: {
    scans: number;
    analyses: number;
    proposals: number;
    orders: number;
    reconciliations: number;
  };
}

export function usePipelineActivity(limit = 50) {
  const { data, error, isLoading, mutate } = useSWR<ActivityResponse>(
    `/api/pipeline/activity?limit=${limit}`,
    fetcher,
    { refreshInterval: 10_000, dedupingInterval: 5_000 },
  );

  return {
    events: data?.events ?? [],
    counts: data?.counts ?? { scans: 0, analyses: 0, proposals: 0, orders: 0, reconciliations: 0 },
    isLoading,
    error,
    mutate,
  };
}
