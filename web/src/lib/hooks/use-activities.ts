"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { AccountActivity } from "@/lib/broker/types";

interface UseActivitiesParams {
  activityTypes?: string;
  pageSize?: number;
  enabled?: boolean;
}

interface ActivitiesResponse {
  activities: AccountActivity[];
  count: number;
}

export function useActivities(params: UseActivitiesParams = {}) {
  const { activityTypes, pageSize = 50, enabled = true } = params;
  const qs = new URLSearchParams();
  qs.set("page_size", String(pageSize));
  qs.set("direction", "desc");
  if (activityTypes) qs.set("activity_types", activityTypes);

  return useSWR<ActivitiesResponse>(
    enabled ? `/api/activities?${qs.toString()}` : null,
    fetcher,
    {
      refreshInterval: 30_000,
      revalidateOnFocus: true,
      dedupingInterval: 10_000,
    }
  );
}
