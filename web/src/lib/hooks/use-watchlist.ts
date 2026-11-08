"use client";

import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { fetcher } from "@/lib/api/fetcher";

const WATCHLIST_KEY = "/api/watchlist";

interface WatchlistResponse {
  watchlist: Record<string, unknown>[];
}

export function useWatchlist() {
  const swr = useSWR<WatchlistResponse>(WATCHLIST_KEY, fetcher, {
    refreshInterval: 30_000,
    dedupingInterval: 15_000,
    keepPreviousData: true,
  });
  return {
    data: swr.data,
    error: swr.error,
    isLoading: swr.isLoading,
    mutate: swr.mutate,
  };
}

export function useAddToWatchlist() {
  return useSWRMutation(
    WATCHLIST_KEY,
    async (
      _key: string,
      {
        arg,
      }: {
        arg: {
          symbol: string;
          companyName?: string;
          setupType?: string;
          buyPoint?: number;
          alertPrice?: number;
          notes?: string;
        };
      }
    ) => {
      const resp = await fetch(WATCHLIST_KEY, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(arg),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.error ?? "Failed to add");
      }
      return resp.json();
    }
  );
}

export function useUpdateWatchlistItem() {
  return useSWRMutation(
    WATCHLIST_KEY,
    async (
      _key: string,
      {
        arg,
      }: {
        arg: {
          id: number;
          buyPoint?: number;
          alertPrice?: number;
          notes?: string;
        };
      }
    ) => {
      const resp = await fetch(`${WATCHLIST_KEY}/${arg.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(arg),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.error ?? "Failed to update");
      }
      return resp.json();
    }
  );
}

export function useRemoveWatchlistItem() {
  return useSWRMutation(
    WATCHLIST_KEY,
    async (_key: string, { arg }: { arg: { id: number } }) => {
      const resp = await fetch(`${WATCHLIST_KEY}/${arg.id}`, {
        method: "DELETE",
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.error ?? "Failed to remove");
      }
      return resp.json();
    }
  );
}
