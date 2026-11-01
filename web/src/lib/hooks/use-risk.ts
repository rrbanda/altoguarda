/**
 * SWR hooks for risk data
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface RiskResponse {
  summary: Record<string, unknown>;
  circuitBreakers: {
    name: string;
    status: string;
    current: number | string;
    limit: number | string;
    message?: string;
  }[];
  regime: {
    regime: string;
    spyChange: number | string;
    vixLevel: number | string;
    updatedAt: string;
    confidence?: number | string;
  };
  configVersion: string;
}

export function useRisk() {
  return useSWR<RiskResponse>("/api/risk", fetcher, { refreshInterval: 30_000 });
}
