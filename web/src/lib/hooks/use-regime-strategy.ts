"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export interface RegimeStrategy {
  regime: string;
  spyChange: number | null;
  vixLevel: number | null;
  strategy: string | null;
  strategyName: string | null;
  strategyIcon: string | null;
  strategyTagline: string | null;
  regimeGuidance: string | null;
  minBaseScore: number;
  preferredSetupTypes: string[];
  maxNewCandidates: number;
  scanLabel: string;
}

export function useRegimeStrategy() {
  return useSWR<RegimeStrategy>("/api/discover/regime-strategy", fetcher, {
    refreshInterval: 60_000,
  });
}
