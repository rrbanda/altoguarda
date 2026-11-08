"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export interface ChatContext {
  timeOfDay: "pre_market" | "market_hours" | "after_hours" | "weekend";
  positionCount: number;
  nearStopCount: number;
  pendingProposals: number;
  actionableCandidates: number;
  lastScanAgeMinutes: number | null;
  regime: string;
  criticalAlerts: number;
  hasTradingPlan: boolean;
  hasTraderProfile: boolean;
}

export function useChatContext() {
  return useSWR<ChatContext>("/api/chat/context", fetcher, {
    refreshInterval: 30_000,
    keepPreviousData: true,
    revalidateOnFocus: false,
  });
}
