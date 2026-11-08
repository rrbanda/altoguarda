/**
 * SWR hooks for health monitoring
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface HealthResponse {
  status: "UP" | "DOWN" | "DEGRADED" | "UNKNOWN";
  services: unknown[];
  timestamp: string;
}

export function useHealth() {
  return useSWR<HealthResponse>("/api/health", fetcher, {
    refreshInterval: 30_000,
    keepPreviousData: true,
    revalidateOnFocus: false,
  });
}

export function useHealthServices() {
  return useSWR("/api/health/services", fetcher, {
    refreshInterval: 30_000,
    keepPreviousData: true,
  });
}

export function useReconciliation() {
  return useSWR("/api/health/reconciliation", fetcher, {
    refreshInterval: 60_000,
    keepPreviousData: true,
  });
}
