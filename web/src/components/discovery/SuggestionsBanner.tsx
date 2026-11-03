"use client";

import useSWR from "swr";
import { ArrowRight } from "lucide-react";
import { fetcher } from "@/lib/api/fetcher";

interface Suggestion {
  id: number;
  symbol: string;
  message: string;
  distanceToPivotPct: number;
}

export function SuggestionsBanner({
  onPromote,
}: {
  onPromote: (id: number) => void;
}) {
  const { data } = useSWR<{ suggestions: Suggestion[] }>(
    "/api/discover/suggestions",
    fetcher,
    {
      refreshInterval: 0,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      keepPreviousData: true,
      dedupingInterval: 60_000,
    }
  );

  const items = data?.suggestions?.slice(0, 5) ?? [];
  if (items.length === 0) return null;

  return (
    <div className="rounded-lg border border-accent/25 bg-accent/[0.04] px-3 py-2">
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
        Setup forming (10–15% of pivot)
      </p>
      <div className="flex flex-wrap gap-2">
        {items.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onPromote(s.id)}
            className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-background/80 px-2 py-1 text-[11px] font-medium hover:bg-accent/10"
            title={s.message}
          >
            {s.symbol}
            <span className="tabular-nums text-muted-foreground">
              {s.distanceToPivotPct.toFixed(1)}%
            </span>
            <ArrowRight className="h-3 w-3 text-accent" />
          </button>
        ))}
      </div>
    </div>
  );
}
