"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface AccountData {
  accountId: string;
  mode: "PAPER" | "LIVE";
  broker: string;
  equity: number;
  buyingPower: number;
  cash: number;
  unsettledCash: number;
  portfolioValue: number;
  dailyPnl: number;
  dailyPnlPct: number;
  lastUpdated: string;
}

export function useAccount() {
  return useSWR<AccountData>("/api/portfolio/account", fetcher, {
    refreshInterval: 30_000, // 30s
    revalidateOnFocus: true,
    dedupingInterval: 10_000,
  });
}
