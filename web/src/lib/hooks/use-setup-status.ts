"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface SetupStatusPlan {
  isConfigured: boolean;
  symbols: string[];
  traderProfile: { completedAt?: string };
}

export function useSetupStatus() {
  const { data, isLoading } = useSWR<SetupStatusPlan>(
    "/api/settings/trading-plan",
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 30_000 },
  );
  return {
    isComplete: data?.isConfigured ?? false,
    hasSymbols: (data?.symbols?.length ?? 0) > 0,
    hasProfile: !!data?.traderProfile?.completedAt,
    isLoading,
  };
}
