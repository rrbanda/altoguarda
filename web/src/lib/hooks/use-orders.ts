/**
 * SWR hooks for orders
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface OrdersResponse {
  orders: Record<string, unknown>[];
  count?: number;
}

interface OrderFilters {
  status?: string;
  symbol?: string;
  limit?: number;
}

export function useOrders(filters?: OrderFilters) {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.symbol) params.set("symbol", filters.symbol);
  if (filters?.limit) params.set("limit", filters.limit.toString());

  const qs = params.toString();
  const key = `/api/orders${qs ? `?${qs}` : ""}`;

  return useSWR<OrdersResponse>(key, fetcher, { refreshInterval: 5_000 });
}

export function useOrder(clientOrderId: string | null) {
  return useSWR(
    clientOrderId ? `/api/orders/${clientOrderId}` : null,
    fetcher,
    { refreshInterval: 3_000 }
  );
}
