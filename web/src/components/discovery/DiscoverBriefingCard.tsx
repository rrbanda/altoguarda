"use client";

import { useState } from "react";
import useSWR from "swr";
import { ChevronDown, Radio } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetcher } from "@/lib/api/fetcher";

interface BriefingItem {
  id: number;
  symbol: string;
  note: string;
  stage: string;
}

interface DiscoverBriefingResponse {
  generatedAt: string;
  summary: string;
  counts: Record<string, number>;
  newQualified: BriefingItem[];
  approachingPivot: BriefingItem[];
  deteriorating: BriefingItem[];
  earningsRisk: BriefingItem[];
}

export function DiscoverBriefingCard() {
  const { data, isLoading } = useSWR<DiscoverBriefingResponse>(
    "/api/discover/briefing",
    fetcher,
    {
      refreshInterval: 0,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      keepPreviousData: true,
      dedupingInterval: 60_000,
    }
  );
  // Collapsed by default — reduces visual churn on the board
  const [open, setOpen] = useState(false);

  if (isLoading && !data) {
    return <div className="h-10 rounded-xl border border-border/40 bg-card/30" />;
  }
  if (!data) return null;

  return (
    <div className="rounded-xl border border-border/60 bg-card/50 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Radio className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="text-xs font-semibold text-foreground">Discover briefing</span>
          <span className="truncate text-[11px] text-muted-foreground">{data.summary}</span>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
        />
      </button>
      {open && (
        <div className="grid gap-3 border-t border-border/50 px-3 py-3 sm:grid-cols-2 lg:grid-cols-4">
          <BriefList title="New Qualified" items={data.newQualified} />
          <BriefList title="Near pivot" items={data.approachingPivot} />
          <BriefList title="Deteriorating" items={data.deteriorating} />
          <BriefList title="Earnings ≤7d" items={data.earningsRisk} />
        </div>
      )}
    </div>
  );
}

function BriefList({ title, items }: { title: string; items: BriefingItem[] }) {
  return (
    <div>
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      {items.length === 0 ? (
        <p className="text-[11px] text-muted-foreground/70">None</p>
      ) : (
        <ul className="space-y-1">
          {items.slice(0, 4).map((i) => (
            <li key={`${title}-${i.id}`} className="text-[11px] leading-snug">
              <span className="font-semibold">{i.symbol}</span>{" "}
              <span className="text-muted-foreground">{i.note}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
