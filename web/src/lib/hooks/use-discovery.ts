/**
 * SWR hook for discovery / scan candidates
 */

"use client";

import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { fetcher } from "@/lib/api/fetcher";

interface ScanRun {
  scanId: string;
  status: "RUNNING" | "COMPLETED" | "FAILED" | "NO_TRADE";
  regime: string | null;
  regimeData: string | null;
  candidateCount: number | null;
  qualifiedCount: number | null;
  universeSize: number | null;
  noTradeReason: string | null;
  triggeredBy: string;
  scanDurationMs: number | null;
  startedAt: string;
  completedAt: string | null;
}

interface ScanCandidateRow {
  id: number;
  scanId: string;
  symbol: string;
  companyName: string | null;
  score: number;
  rank: number;
  setupType: string;
  currentPrice: string | null;
  entryZone: string | null;
  stopArea: string | null;
  targetArea: string | null;
  rewardToRisk: string | null;
  volumeSignal: string | null;
  relativeStrength: number | null;
  sector: string | null;
  earningsDays: number | null;
  scansMatched: string[] | null;
  riskNote: string | null;
  trendStatus: string | null;
  actionQueue: string | null;
  baseScore: number | null;
  sepaPassCount: number | null;
  pivotPrice: string | null;
  distanceToPivot: string | null;
  setupReasoning: string | null;
  dataTimestamp: string | null;
  createdAt: string;
}

interface DiscoveryResponse {
  scan: ScanRun | null;
  candidates: ScanCandidateRow[];
}

interface TriggerScanResponse {
  scanId: string;
  status: string;
  message: string;
}

export type { ScanRun, ScanCandidateRow };

export function useDiscovery() {
  const swr = useSWR<DiscoveryResponse>("/api/discover", fetcher, {
    refreshInterval: 10_000,
    keepPreviousData: true, // Don't flash empty during revalidation
  });

  const isScanning = swr.data?.scan?.status === "RUNNING";

  return {
    ...swr,
    scan: swr.data?.scan ?? null,
    candidates: swr.data?.candidates ?? [],
    isScanning,
  };
}

async function triggerScan(url: string) {
  const resp = await fetch(url, { method: "POST" });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({ error: "Scan failed" }));
    const msg = body.detail ?? body.error ?? `Scan trigger failed (${resp.status})`;
    throw new Error(msg);
  }
  return resp.json() as Promise<TriggerScanResponse>;
}

export function useTriggerScan() {
  return useSWRMutation("/api/discover/scan", triggerScan);
}
