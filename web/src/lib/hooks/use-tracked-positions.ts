"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export function useTrackedPositions(
  status: "OPEN" | "CLOSED" | "ALL" = "OPEN"
) {
  return useSWR<{ positions: TrackedPosition[] }>(
    `/api/positions?status=${status}`,
    fetcher,
    {
      refreshInterval: 15_000,
      revalidateOnFocus: true,
      dedupingInterval: 5_000,
    }
  );
}

export interface TrackedPosition {
  id: number;
  symbol: string;
  companyName: string | null;
  quantity: number;
  avgEntryPrice: string;
  currentPrice: string | null;
  entryOrderId: number | null;
  stopOrderId: number | null;
  targetOrderId: number | null;
  proposalId: string | null;
  setupType: string;
  entryDate: string;
  regimeAtEntry: string;
  initialRisk: string;
  currentStop: string;
  stopMethod: string;
  targetPrice: string | null;
  timeStopDays: number | null;
  status: string;
  exitPrice: string | null;
  exitDate: string | null;
  exitReason: string | null;
  rMultiple: string | null;
  managedBy: string;
  broker: string;
  accountId: string;
  createdAt: string;
  updatedAt: string;
}
