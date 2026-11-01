"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface TradeReflection {
  id: number;
  positionId?: number;
  proposalId?: string;
  symbol: string;
  tradeDate: string;
  setupType?: string;
  entryPrice?: string;
  exitPrice?: string;
  holdingDays?: number;
  rawReturn?: string;
  alphaReturn?: string;
  rMultiple?: string;
  reflection?: string;
  originalThesis?: string;
  thesisOutcome?: string;
  lesson?: string;
  status: string;
  settledAt?: string;
  createdAt: string;
}

interface ReflectionsResponse {
  reflections: TradeReflection[];
}

export function useReflections(filters?: { symbol?: string; status?: string; limit?: number }) {
  const params = new URLSearchParams();
  if (filters?.symbol) params.set("symbol", filters.symbol);
  if (filters?.status) params.set("status", filters.status);
  if (filters?.limit) params.set("limit", filters.limit.toString());

  const qs = params.toString();
  const key = `/api/reflections${qs ? `?${qs}` : ""}`;

  return useSWR<ReflectionsResponse>(key, fetcher, { refreshInterval: 10_000 });
}

export type { TradeReflection };
