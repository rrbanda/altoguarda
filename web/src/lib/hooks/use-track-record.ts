"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { TrackRecordStats } from "@/lib/services/track-record-service";

export function useTrackRecord(period: "30d" | "90d" | "all" = "all") {
  return useSWR<TrackRecordStats>(
    `/api/discover/track-record?period=${period}`,
    fetcher,
    { refreshInterval: 120_000 }
  );
}
