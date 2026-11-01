/**
 * SWR hooks for journal
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

export function useJournal(limit?: number) {
  const params = limit ? `?limit=${limit}` : "";
  return useSWR(`/api/journal${params}`, fetcher, {
    refreshInterval: 30_000,
  });
}

export function useJournalEntry(id: number | null) {
  return useSWR(id ? `/api/journal/${id}` : null, fetcher);
}
