/**
 * SWR hooks for on-demand analysis triggering and status polling.
 *
 * - useTriggerAnalysis: POST /api/analysis/trigger (fire-and-forget)
 * - useAnalysisRuns: GET /api/analysis/trigger (poll active runs)
 */

"use client";

import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { fetcher } from "@/lib/api/fetcher";

/* ── Types ──────────────────────────────────────────────── */

interface TriggerAnalysisRequest {
  symbol: string;
  setupType?: string;
  entryPrice?: number;
  stopPrice?: number;
  targetPrice?: number;
}

interface TriggerAnalysisResponse {
  runId: string;
  status: string;
  symbol: string;
  message: string;
}

interface AnalysisRun {
  runId: string;
  symbol: string;
  status: "RUNNING" | "COMPLETED" | "FAILED";
  startedAt: string;
  setupType?: string;
}

interface AnalysisRunsResponse {
  runs: AnalysisRun[];
}

export type { TriggerAnalysisRequest, TriggerAnalysisResponse, AnalysisRun };

/* ── Trigger mutation ───────────────────────────────────── */

async function triggerAnalysis(
  url: string,
  { arg }: { arg: TriggerAnalysisRequest }
): Promise<TriggerAnalysisResponse> {
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(arg),
  });

  if (!resp.ok) {
    const body = await resp.json().catch(() => ({ error: "Trigger failed" }));
    throw new Error(
      body.error ?? `Analysis trigger failed (${resp.status})`
    );
  }

  return resp.json();
}

export function useTriggerAnalysis() {
  return useSWRMutation("/api/analysis/trigger", triggerAnalysis);
}

/* ── Active runs polling ────────────────────────────────── */

export function useAnalysisRuns(enabled = true) {
  return useSWR<AnalysisRunsResponse>(
    enabled ? "/api/analysis/trigger" : null,
    fetcher,
    { refreshInterval: 3_000 }
  );
}

/* ── Single symbol run status ───────────────────────────── */

export function useAnalysisRunStatus(symbol: string | null) {
  return useSWR<AnalysisRun>(
    symbol ? `/api/analysis/trigger?symbol=${symbol}` : null,
    fetcher,
    { refreshInterval: 3_000 }
  );
}
