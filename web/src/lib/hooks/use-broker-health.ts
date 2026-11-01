"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { SessionHealth } from "@/lib/broker/types";

interface BrokerHealthResponse extends SessionHealth {
  broker: string;
  timestamp: string;
}

export function useBrokerHealth() {
  return useSWR<BrokerHealthResponse>("/api/health/broker", fetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
    dedupingInterval: 15_000,
  });
}
