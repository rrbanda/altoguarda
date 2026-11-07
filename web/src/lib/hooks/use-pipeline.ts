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

interface PipelineActivityResponse {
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
  return useSWR<PipelineActivityResponse>(
    `/api/pipeline/activity?limit=${limit}`,
    fetcher,
    { refreshInterval: 30_000 }
  );
}

export interface HermesJob {
  id?: string;
  name?: string;
  schedule?: string;
  script?: string;
  no_agent?: boolean;
  last_run?: {
    status?: string;
    started_at?: string;
    completed_at?: string;
    output?: string;
    error?: string;
  };
  next_run?: string;
  enabled?: boolean;
  [key: string]: unknown;
}

export interface HermesSession {
  id: string;
  source?: string;
  created_at?: string;
  updated_at?: string;
  title?: string;
  status?: string;
  message_count?: number;
  [key: string]: unknown;
}

interface HermesResponse {
  available: boolean;
  jobs: HermesJob[];
  sessions: HermesSession[];
  health: Record<string, unknown> | null;
  message?: string;
}

export function useHermesStatus() {
  return useSWR<HermesResponse>("/api/pipeline/hermes", fetcher, {
    refreshInterval: 60_000,
  });
}
