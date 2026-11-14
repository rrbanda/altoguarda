"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { AutomationLevel } from "@/types/trading";

export interface RegimeStrategy {
  regime: string;
  spyChange: number | null;
  vixLevel: number | null;
  strategy: string | null;
  strategyName: string | null;
  strategyIcon: string | null;
  strategyTagline: string | null;
  templateLabel: string;
  regimeGuidance: string | null;
  minBaseScore: number;
  preferredSetupTypes: string[];
  maxNewCandidates: number;
  scanLabel: string;
  automationLevel: AutomationLevel;
  byosActive: boolean;
  byosLastScreened: string | null;
}

export function useRegimeStrategy() {
  return useSWR<RegimeStrategy>("/api/discover/regime-strategy", fetcher, {
    refreshInterval: 60_000,
  });
}
