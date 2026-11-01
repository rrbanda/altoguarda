/**
 * SWR hooks for briefings
 */

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { BriefingSection } from "@/lib/services/briefing-service";

export interface BriefingData {
  briefingId: string;
  type: string;
  targetDate: string;
  generatedAt: string;
  hermesSessionId: string | null;
  regime: string | null;
  summary: string | null;
  sections: BriefingSection[];
  actionItems: string[] | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

interface BriefingsListResponse {
  briefings: BriefingData[];
}

interface BriefingSingleResponse {
  briefing: BriefingData | null;
}

/** List briefings by type + date range. */
export function useBriefings(opts: {
  type?: string;
  from?: string;
  to?: string;
}) {
  const params = new URLSearchParams();
  if (opts.type) params.set("type", opts.type);
  if (opts.from) params.set("from", opts.from);
  if (opts.to) params.set("to", opts.to);

  const key = `/api/briefings?${params.toString()}`;

  return useSWR<BriefingsListResponse>(key, fetcher, {
    refreshInterval: 60_000,
  });
}

/** Get the latest briefing of a given type. */
export function useLatestBriefing(type: string) {
  return useSWR<BriefingSingleResponse>(
    `/api/briefings?type=${type}&latest=true`,
    fetcher,
    { refreshInterval: 60_000 }
  );
}

/** Get a single briefing by ID. */
export function useBriefing(id: string | null) {
  return useSWR<BriefingSingleResponse>(
    id ? `/api/briefings/${id}` : null,
    fetcher
  );
}
