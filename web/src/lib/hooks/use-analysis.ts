/**
 * SWR hooks for on-demand analysis triggering and status polling.
 *
 * - useTriggerAnalysis: POST /api/analysis/trigger (fire-and-forget)
 * - useAnalysisRuns: GET /api/analysis/trigger (poll active runs)
 */

"use client";

import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { fetcher, ApiError } from "@/lib/api/fetcher";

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

class TriggerError extends Error {
  info: { error: string; halted?: boolean };
  status: number;

  constructor(message: string, status: number, info: { error: string; halted?: boolean }) {
    super(message);
    this.name = "TriggerError";
    this.status = status;
    this.info = info;
  }
}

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
    throw new TriggerError(
      body.error ?? `Analysis trigger failed (${resp.status})`,
      resp.status,
      body
    );
  }

  return resp.json();
}

export function useTriggerAnalysis() {
  return useSWRMutation("/api/analysis/trigger", triggerAnalysis);
}

/* ── Cancel a running analysis ──────────────────────────── */

async function cancelAnalysis(
  url: string,
  { arg }: { arg: { symbol: string } }
): Promise<{ status: string; message: string }> {
  const resp = await fetch(`${url}?symbol=${arg.symbol}`, {
    method: "DELETE",
  });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({ error: "Cancel failed" }));
    throw new Error(body.error ?? `Cancel failed (${resp.status})`);
  }
  return resp.json();
}

export function useCancelAnalysis() {
  return useSWRMutation("/api/analysis/trigger", cancelAnalysis);
}

/* ── Active runs polling ────────────────────────────────── */

export function useAnalysisRuns(enabled = true) {
  return useSWR<AnalysisRunsResponse>(
    enabled ? "/api/analysis/trigger" : null,
    fetcher,
    {
      refreshInterval: 3_000,
      onErrorRetry: (err, _key, _config, revalidate, { retryCount }) => {
        if (err instanceof ApiError && err.status === 401) return;
        if (retryCount >= 3) return;
        setTimeout(() => revalidate({ retryCount }), 5000);
      },
    }
  );
}

export interface PersistedAnalysisRun {
  runId: string;
  symbol: string;
  status: string;
  setupType?: string | null;
  entryPriceHint?: string | null;
  stopPriceHint?: string | null;
  targetPriceHint?: string | null;
  convictionRating?: string | null;
  resultPayload?: Record<string, unknown> | null;
  completedPhases?: string[] | null;
  errorMessage?: string | null;
  proposalId?: string | null;
  source?: string | null;
  startedAt: string;
  completedAt?: string | null;
}

export function usePersistedAnalysisRuns(enabled = true) {
  return useSWR<{ runs: PersistedAnalysisRun[] }>(
    enabled ? "/api/analysis/runs?limit=50" : null,
    fetcher,
    {
      refreshInterval: 5_000,
      keepPreviousData: true,
      onErrorRetry: (err, _key, _config, revalidate, { retryCount }) => {
        if (err instanceof ApiError && err.status === 401) return;
        if (retryCount >= 3) return;
        setTimeout(() => revalidate({ retryCount }), 5000);
      },
    }
  );
}

/* ── Single symbol run status ───────────────────────────── */

export function useAnalysisRunStatus(symbol: string | null) {
  return useSWR<AnalysisRun>(
    symbol ? `/api/analysis/trigger?symbol=${symbol}` : null,
    fetcher,
    {
      refreshInterval: 3_000,
      onErrorRetry: (err, _key, _config, revalidate, { retryCount }) => {
        if (err instanceof ApiError && err.status === 401) return;
        if (retryCount >= 3) return;
        setTimeout(() => revalidate({ retryCount }), 5000);
      },
    }
  );
}

/** OD-AN-01 — create proposal from persisted analysis run (user-gated). */
export async function draftProposalFromRun(runId: string): Promise<{
  proposalId: string;
  alreadyExists?: boolean;
  message?: string;
  tradingMode?: string;
  error?: string;
}> {
  const resp = await fetch(`/api/analysis/runs/${runId}/draft-proposal`, {
    method: "POST",
  });
  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(
      body.error ?? `Draft proposal failed (${resp.status})`
    ) as Error & { code?: string; tradingMode?: string };
    err.code = body.code;
    err.tradingMode = body.tradingMode;
    throw err;
  }
  return body;
}
