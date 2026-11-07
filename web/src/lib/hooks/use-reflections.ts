"use client";

import useSWR from "swr";
import useSWRMutation from "swr/mutation";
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
  benchmarkReturn?: string;
  benchmarkSymbol?: string;
  exitReason?: string;
  convictionAtEntry?: string;
  entryDate?: string;
  exitDate?: string;
  status: string;
  settledAt?: string;
  retryCount?: number;
  failedReason?: string;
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

/* ── Settlement Stats ──────────────────────────────────────── */

interface SetupBreakdown {
  setup: string;
  trades: number;
  winRate: number;
  avgR: number;
  avgAlpha: number;
  topLesson: string | null;
}

interface RecentReflection {
  tradeDate: string;
  rMultiple: number;
  rawReturn: number;
  alphaReturn: number;
  thesisOutcome: string | null;
  symbol: string;
}

interface MonthlyR {
  month: string;
  totalR: number;
  trades: number;
  avgR: number;
}

interface SettlementStats {
  total: number;
  pending: number;
  settled: number;
  failed: number;
  winRate: number;
  avgR: number;
  thesisAccuracy: number;
  thesisBreakdown: {
    confirmed: number;
    invalidated: number;
    partial: number;
    inconclusive: number;
  };
  avgAlpha: number;
  setupBreakdown: SetupBreakdown[];
  recentReflections: RecentReflection[];
  monthlyR: MonthlyR[];
}

export function useSettlementStats() {
  return useSWR<SettlementStats>("/api/settlement/stats", fetcher, {
    refreshInterval: 30_000,
  });
}

/* ── Settlement Trigger ────────────────────────────────────── */

async function postTrigger(url: string) {
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error("Settlement trigger failed");
  return res.json();
}

export function useTriggerSettlement() {
  return useSWRMutation("/api/settlement/trigger", postTrigger);
}

export type { TradeReflection, SettlementStats, SetupBreakdown, RecentReflection, MonthlyR };
