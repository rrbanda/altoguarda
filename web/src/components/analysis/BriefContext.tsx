"use client";

import { cn, formatCurrency } from "@/lib/utils";
import type { AnalysisEntry } from "./phases";

export function BriefContext({
  entry,
  fromDiscover,
}: {
  entry: AnalysisEntry;
  fromDiscover: boolean;
}) {
  const sector = entry.instrumentIdentity?.sector;
  const hasLevels =
    entry.entryPrice > 0 || entry.stopPrice > 0 || entry.targetPrice > 0;

  return (
    <div className="analysis-context-strip">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-bold text-foreground">{entry.symbol}</span>
        {entry.companyName && (
          <>
            <span className="text-border/80">·</span>
            <span className="text-foreground/80">{entry.companyName}</span>
          </>
        )}
        {sector && (
          <>
            <span className="text-border/80">·</span>
            <span>{sector}</span>
          </>
        )}
        {entry.setupType && (
          <>
            <span className="text-border/80">·</span>
            <span>
              Setup{" "}
              <span className="font-medium text-foreground/80">{entry.setupType}</span>
            </span>
          </>
        )}
        {hasLevels && (
          <>
            <span className="text-border/80">·</span>
            <span className="tabular-nums">
              Plan{" "}
              <span className="text-foreground/80">
                {formatCurrency(entry.entryPrice)} / {formatCurrency(entry.stopPrice)} /{" "}
                {formatCurrency(entry.targetPrice)}
              </span>
            </span>
          </>
        )}
        <span className="hidden sm:inline text-border/80">·</span>
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
            fromDiscover ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"
          )}
        >
          {fromDiscover ? "From Discover" : "Manual"}
        </span>
      </div>
    </div>
  );
}
