/**
 * SWR hooks for alerts
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { Alert } from "@/types/trading";

interface AlertsResponse {
  alerts: Alert[];
  unreadCount: number;
}

export function useAlerts(params?: {
  category?: string;
  acknowledged?: boolean;
  limit?: number;
}) {
  const searchParams = new URLSearchParams();
  if (params?.category) searchParams.set("category", params.category);
  if (params?.acknowledged !== undefined)
    searchParams.set("acknowledged", params.acknowledged.toString());
  if (params?.limit) searchParams.set("limit", params.limit.toString());

  const qs = searchParams.toString();
  return useSWR<AlertsResponse>(`/api/alerts${qs ? `?${qs}` : ""}`, fetcher, {
    refreshInterval: 60_000,
    revalidateOnFocus: false,
    dedupingInterval: 15_000,
    keepPreviousData: true,
  });
}

export function useUnreadAlertCount() {
  const { data, ...rest } = useSWR<{ alerts: unknown[]; unreadCount: number }>(
    "/api/alerts?acknowledged=false&limit=1",
    fetcher,
    { refreshInterval: 60_000, revalidateOnFocus: false, dedupingInterval: 15_000, keepPreviousData: true }
  );
  return { count: data?.unreadCount ?? 0, ...rest };
}
