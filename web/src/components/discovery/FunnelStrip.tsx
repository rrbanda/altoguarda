"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface FunnelResponse {
  stages: {
    WATCHLIST: number;
    ON_DECK: number;
    ACTIONABLE: number;
    EXECUTED: number;
    REJECTED: number;
  };
  linkedProposals: number;
  linkedClosedPositions: number;
  bySetupType: Array<{
    setupType: string;
    executed: number;
    closed: number;
    wins: number;
    winRate: number | null;
  }>;
}

export function FunnelStrip() {
  const { data } = useSWR<FunnelResponse>("/api/discover/funnel", fetcher, {
    refreshInterval: 0,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    keepPreviousData: true,
    dedupingInterval: 60_000,
  });

  if (!data) return null;

  const top = data.bySetupType
    .filter((s) => s.closed > 0)
    .sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0))[0];

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border/40 bg-muted/10 px-3 py-1.5 text-[11px] text-muted-foreground">
      <span className="font-semibold uppercase tracking-wider text-muted-foreground/80">
        Funnel
      </span>
      <span>
        Q <span className="font-bold tabular-nums text-foreground">{data.stages.WATCHLIST}</span>
      </span>
      <span className="text-border">→</span>
      <span>
        Deck <span className="font-bold tabular-nums text-foreground">{data.stages.ON_DECK}</span>
      </span>
      <span className="text-border">→</span>
      <span>
        Act <span className="font-bold tabular-nums text-foreground">{data.stages.ACTIONABLE}</span>
      </span>
      <span className="text-border">→</span>
      <span>
        Done <span className="font-bold tabular-nums text-foreground">{data.stages.EXECUTED}</span>
      </span>
      <span className="text-border">·</span>
      <span>
        Linked{" "}
        <span className="font-bold tabular-nums text-foreground">{data.linkedProposals}</span>
      </span>
      <span>
        Closed{" "}
        <span className="font-bold tabular-nums text-foreground">
          {data.linkedClosedPositions}
        </span>
      </span>
      {top && top.winRate != null && (
        <>
          <span className="text-border">·</span>
          <span>
            Best setup{" "}
            <span className="font-semibold text-foreground">{top.setupType}</span>{" "}
            <span className="tabular-nums text-profit">{top.winRate}%</span>
          </span>
        </>
      )}
      {data.stages.REJECTED > 0 && (
        <span className="ml-auto tabular-nums">
          Rejected {data.stages.REJECTED}
        </span>
      )}
    </div>
  );
}
