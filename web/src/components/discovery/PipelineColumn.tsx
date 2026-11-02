"use client";

import { cn } from "@/lib/utils";
import { CandidateCard } from "./CandidateCard";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";

interface PipelineColumnProps {
  title: string;
  count: number;
  stage: "WATCHLIST" | "ON_DECK" | "ACTIONABLE";
  candidates: DiscoverCandidate[];
  selectedId: number | null;
  onSelect: (c: DiscoverCandidate) => void;
  onPromote: (id: number) => void;
  onDemote: (id: number) => void;
  onReject: (id: number) => void;
  onTrade?: (id: number) => void;
  emptyMessage: string;
  accentClass?: string;
}

export function PipelineColumn({
  title,
  count,
  stage,
  candidates,
  selectedId,
  onSelect,
  onPromote,
  onDemote,
  onReject,
  onTrade,
  emptyMessage,
  accentClass,
}: PipelineColumnProps) {
  return (
    <div className="flex flex-col min-h-0">
      {/* Column header — sticky */}
      <div className={cn(
        "sticky top-0 z-10 flex items-center justify-between rounded-t-xl border-b px-3 py-2.5 bg-card/95 backdrop-blur-sm",
        accentClass ?? "border-border/50"
      )}>
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </h3>
          <span className="rounded-full bg-muted/60 px-2 py-0.5 text-[10px] font-bold tabular-nums text-muted-foreground">
            {count}
          </span>
        </div>
      </div>

      {/* Scrollable card list */}
      <div className="flex-1 overflow-y-auto space-y-2 p-2 min-h-[200px]">
        {candidates.length === 0 && (
          <div className="flex items-center justify-center h-[120px] text-center">
            <p className="text-xs text-muted-foreground/60 max-w-[180px] leading-relaxed">
              {emptyMessage}
            </p>
          </div>
        )}
        {candidates.map((c) => (
          <CandidateCard
            key={c.id}
            candidate={c}
            isSelected={selectedId === c.id}
            onClick={() => onSelect(c)}
            onPromote={stage !== "ACTIONABLE" ? () => onPromote(c.id) : undefined}
            onDemote={stage !== "WATCHLIST" ? () => onDemote(c.id) : undefined}
            onReject={() => onReject(c.id)}
            onTrade={stage === "ACTIONABLE" ? () => onTrade?.(c.id) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
