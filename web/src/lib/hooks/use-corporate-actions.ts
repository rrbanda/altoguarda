"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { CorporateAction } from "@/lib/broker/types";

interface CorporateActionsResponse {
  corporate_actions: CorporateAction[];
  count: number;
}

export function useCorporateActions(symbols: string[], enabled = true) {
  const symbolList = symbols.join(",");

  return useSWR<CorporateActionsResponse>(
    enabled && symbols.length > 0
      ? `/api/corporate-actions?symbols=${encodeURIComponent(symbolList)}`
      : null,
    fetcher,
    {
      refreshInterval: 300_000, // 5 min
      revalidateOnFocus: false,
      dedupingInterval: 120_000,
    }
  );
}
