"use client";

import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { fetcher } from "@/lib/api/fetcher";
import type { AutomationLevel } from "@/types/trading";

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
  /** JSON: [{date, close}] last ~20 daily closes */
  priceHistory: string | null;
  stageHistory: string | null;
  lastScanId: string | null;
  addedAt: string;
  promotedAt: string | null;
  updatedAt: string;
  isOnStrategy: boolean;
}

interface PipelineResponse {
  automationLevel?: AutomationLevel;
  candidates: {
    watchlist?: DiscoverCandidate[];
    onDeck?: DiscoverCandidate[];
    actionable?: DiscoverCandidate[];
    results?: DiscoverCandidate[];
  };
  counts: Record<string, number>;
  strategyId?: string;
}

/* ── Hooks ──────────────────────────────────────────────── */

const EMPTY_LIST: DiscoverCandidate[] = [];
const EMPTY_COUNTS: Record<string, number> = {
  WATCHLIST: 0,
  ON_DECK: 0,
  ACTIONABLE: 0,
};

export function useDiscoverPipeline() {
  const swr = useSWR<PipelineResponse>("/api/discover/candidates", fetcher, {
    // Manual refresh + scan mutate only — polling remounted the RSC tree under Turbopack
    refreshInterval: 0,
    keepPreviousData: true,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    dedupingInterval: 30_000,
  });

  // Stable empty refs — avoid new [] each render (prevents effect thrash / UI flash)
  const automationLevel: AutomationLevel = swr.data?.automationLevel ?? "assisted";
  const watchlist = swr.data?.candidates.watchlist ?? EMPTY_LIST;
  const onDeck = swr.data?.candidates.onDeck ?? EMPTY_LIST;
  const actionable = swr.data?.candidates.actionable ?? EMPTY_LIST;
  const results = swr.data?.candidates.results ?? EMPTY_LIST;
  const counts = swr.data?.counts ?? EMPTY_COUNTS;

  return {
    automationLevel,
    watchlist,
    onDeck,
    actionable,
    results,
    counts,
    // Only true on first load — never flip back during background revalidation
    isLoading: swr.isLoading && !swr.data,
    isValidating: swr.isValidating,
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

export function useExecuteCandidate() {
  return useSWRMutation(
    "/api/discover/candidates",
    (_key: string, { arg }: { arg: { id: number } }) =>
      postAction(`/api/discover/candidates/${arg.id}?action=execute`)
  );
}

export function useSetCandidateAlert() {
  return useSWRMutation(
    "/api/discover/candidates",
    async (_key: string, { arg }: { arg: { id: number; price: number | null } }) => {
      const resp = await fetch(`/api/discover/candidates/${arg.id}?action=alert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price: arg.price }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({ error: "Alert failed" }));
        throw new Error(body.error ?? `Failed (${resp.status})`);
      }
      return resp.json();
    }
  );
}
