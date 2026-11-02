"use client";

import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { fetcher } from "@/lib/api/fetcher";

/* ── Types ──────────────────────────────────────────────── */

export interface DiscoverCandidate {
  id: number;
  symbol: string;
  companyName: string | null;
  stage: string;
  score: number;
  baseScore: number | null;
  sepaPassCount: number | null;
  sepaDetails: string | null;
  setupType: string | null;
  currentPrice: string | null;
  pivotPrice: string | null;
  distanceToPivotPct: string | null;
  volumeSignal: string | null;
  relativeStrength: number | null;
  explanation: string | null;
  setupReasoning: string | null;
  tvConsensus: string | null;
  sector: string | null;
  earningsDays: number | null;
  riskNote: string | null;
  planEntry: string | null;
  planStop: string | null;
  planTarget: string | null;
  planRewardRisk: string | null;
  planShares: number | null;
  planRiskAmount: string | null;
  planRiskPct: string | null;
  alertPrice: string | null;
  alertActive: boolean | null;
  rejectionReason: string | null;
  rejectedAt: string | null;
  sources: string[] | null;
  scoreHistory: string | null;
  stageHistory: string | null;
  lastScanId: string | null;
  addedAt: string;
  promotedAt: string | null;
  updatedAt: string;
}

interface PipelineResponse {
  candidates: {
    watchlist: DiscoverCandidate[];
    onDeck: DiscoverCandidate[];
    actionable: DiscoverCandidate[];
  };
  counts: Record<string, number>;
}

/* ── Hooks ──────────────────────────────────────────────── */

export function useDiscoverPipeline() {
  const swr = useSWR<PipelineResponse>("/api/discover/candidates", fetcher, {
    refreshInterval: 30_000, // 30s
    keepPreviousData: true,
    revalidateOnFocus: false,
  });

  const watchlist = swr.data?.candidates.watchlist ?? [];
  const onDeck = swr.data?.candidates.onDeck ?? [];
  const actionable = swr.data?.candidates.actionable ?? [];
  const counts = swr.data?.counts ?? { WATCHLIST: 0, ON_DECK: 0, ACTIONABLE: 0 };

  return {
    watchlist,
    onDeck,
    actionable,
    counts,
    isLoading: swr.isLoading,
    error: swr.error,
    mutate: swr.mutate,
  };
}

/* ── Mutations ─────────────────────────────────────────── */

async function postAction(url: string) {
  const resp = await fetch(url, { method: "POST" });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({ error: "Action failed" }));
    throw new Error(body.error ?? `Failed (${resp.status})`);
  }
  return resp.json();
}

export function usePromoteCandidate() {
  return useSWRMutation(
    "/api/discover/candidates",
    (_key: string, { arg }: { arg: { id: number } }) =>
      postAction(`/api/discover/candidates/${arg.id}?action=promote`)
  );
}

export function useDemoteCandidate() {
  return useSWRMutation(
    "/api/discover/candidates",
    (_key: string, { arg }: { arg: { id: number } }) =>
      postAction(`/api/discover/candidates/${arg.id}?action=demote`)
  );
}

export function useRejectCandidate() {
  return useSWRMutation(
    "/api/discover/candidates",
    (_key: string, { arg }: { arg: { id: number; reason: string } }) =>
      fetch(`/api/discover/candidates/${arg.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: arg.reason }),
      }).then((r) => r.json())
  );
}

export function useUpdateTradePlan() {
  return useSWRMutation(
    "/api/discover/candidates",
    (_key: string, { arg }: { arg: { id: number; entry: string; stop: string; target: string; rewardRisk?: number; shares?: number; riskAmount?: number; riskPct?: number } }) =>
      fetch(`/api/discover/candidates/${arg.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(arg),
      }).then((r) => r.json())
  );
}
