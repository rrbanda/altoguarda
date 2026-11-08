/**
 * SWR hooks for risk data
 */

"use client";

import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { fetcher } from "@/lib/api/fetcher";

// ── Types ──

export interface RiskSummary {
  heat: number;
  heatLimit: number;
  dailyPnl: number;
  dailyPnlPct: number;
  drawdownPct: number;
  drawdownPausePct: number;
  drawdownHardStopPct: number;
  positionCount: number;
  maxPositions: number;
  largestPosition: { symbol: string; pct: number } | null;
  equity: number;
  peakEquity: number;
  buyingPower: number;
  cash: number;
  unsettledCash: number;
  nextTradeBudget: number;
  nextTradeRiskPct: number;
  dailyLossLimitPct: number;
}

export interface PositionHeat {
  symbol: string;
  heatPct: number;
  riskAmount: number;
  entry: number;
  stop: number;
  current: number | null;
  sector: string | null;
  stopMethod: string;
  unrealizedPnl: number | null;
}

export interface CircuitBreakerData {
  name: string;
  status: "OK" | "WARNING" | "TRIGGERED";
  current: number;
  limit: number;
  message: string;
}

export interface RegimeData {
  regime: string;
  spyChange: number;
  vixLevel: number;
  updatedAt: string;
  confidence?: number;
}

export interface RiskResponse {
  summary: RiskSummary;
  positionHeat: PositionHeat[];
  sectorExposure: Record<string, { pct: number; count: number }>;
  circuitBreakers: CircuitBreakerData[];
  regime: RegimeData;
  configVersion: string;
}

export interface RiskSnapshot {
  capturedAt: string;
  equity: string;
  peakEquity: string;
  heat: string;
  heatLimit: string;
  drawdownPct: string;
  dailyPnl: string | null;
  positionCount: number;
  regime: string;
  buyingPower: string | null;
  breakerDailyLoss: string;
  breakerDrawdown: string;
  breakerHeat: string;
  breakerPositions: string;
}

export interface RiskEvent {
  id: number;
  eventType: string;
  symbol: string | null;
  details: Record<string, unknown>;
  severity: string;
  createdAt: string;
}

export interface WhatIfResult {
  scenario: {
    symbol: string;
    entry: number;
    stop: number;
    target: number | null;
    shares: number;
    riskAmount: number;
    riskPct: number;
  };
  sizing: { suggestedShares: number; riskAmount: number; riskPct: number };
  gate: {
    decision: string;
    reasons: string[];
    checks: Array<{ name: string; passed: boolean; reason?: string }>;
    heatBefore: number;
    heatAfter: number;
  };
  portfolio: {
    equity: number;
    currentHeat: number;
    positionCount: number;
    drawdownPct: number;
  };
}

export interface StressResult {
  allStopsHit: {
    totalLoss: number;
    totalLossPct: number;
    equityAfter: number;
    perPosition: Array<{ symbol: string; loss: number; lossPct: number }>;
  };
  marketDrops: Array<{
    scenarioPct: number;
    estimatedLoss: number;
    estimatedLossPct: number;
    equityAfter: number;
  }>;
  portfolio: {
    equity: number;
    totalMarketValue: number;
    positionCount: number;
  };
}

// ── Hooks ──

export function useRisk() {
  return useSWR<RiskResponse>("/api/risk", fetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: false,
    dedupingInterval: 15_000,
    errorRetryInterval: 30_000,
    errorRetryCount: 3,
    keepPreviousData: true,
  });
}

export function useRiskHistory(days: number = 90) {
  return useSWR<{ snapshots: RiskSnapshot[]; days: number }>(
    `/api/risk/history?days=${days}`,
    fetcher,
    { refreshInterval: 0, revalidateOnFocus: false, dedupingInterval: 60_000 }
  );
}

export function useRiskEvents(opts?: { limit?: number; offset?: number; type?: string }) {
  const params = new URLSearchParams();
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.offset) params.set("offset", String(opts.offset));
  if (opts?.type) params.set("type", opts.type);
  const qs = params.toString();
  return useSWR<{ events: RiskEvent[]; total: number }>(
    `/api/risk/events${qs ? `?${qs}` : ""}`,
    fetcher,
    { refreshInterval: 60_000, revalidateOnFocus: false }
  );
}

export function useRiskWhatIf() {
  return useSWRMutation<
    WhatIfResult,
    Error,
    string,
    { symbol: string; entry: number; stop: number; target?: number; shares?: number }
  >("/api/risk/what-if", async (url, { arg }) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(arg),
    });
    if (!res.ok) throw new Error((await res.json()).error ?? "What-if failed");
    return res.json();
  });
}

export function useRiskStress() {
  return useSWR<StressResult>("/api/risk/stress", fetcher, {
    refreshInterval: 0,
    revalidateOnFocus: false,
    dedupingInterval: 120_000,
  });
}

export function useKillSwitch() {
  const status = useSWR<{ active: boolean; reason: string | null }>(
    "/api/settings/kill-switch",
    fetcher,
    { refreshInterval: 30_000 }
  );

  const toggle = useSWRMutation<
    { success: boolean; message: string },
    Error,
    string,
    { action: "activate" | "deactivate" }
  >("/api/settings/kill-switch", async (url, { arg }) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(arg),
    });
    if (!res.ok) throw new Error((await res.json()).error ?? "Kill switch failed");
    return res.json();
  });

  return { ...status, toggle };
}
