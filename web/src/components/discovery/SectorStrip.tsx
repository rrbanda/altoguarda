"use client";

import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface SectorStripProps {
  candidates: Array<{ sector: string | null }>;
}

export function SectorStrip({ candidates }: SectorStripProps) {
  const sectorCounts = new Map<string, number>();
  for (const c of candidates) {
    const sector = c.sector ?? "Unknown";
    sectorCounts.set(sector, (sectorCounts.get(sector) ?? 0) + 1);
  }

  const sorted = Array.from(sectorCounts.entries()).sort((a, b) => b[1] - a[1]);
  const total = candidates.length;
  const topConcentration = sorted.length > 0 ? sorted[0][1] / total : 0;
  const concentrated = topConcentration > 0.4 && total >= 5;

  if (sorted.length === 0) return null;

  return (
    <div className="rounded-xl border border-border/50 bg-card/50 p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Sector Concentration
        </span>
        {concentrated && (
          <span className="flex items-center gap-1 text-[10px] font-medium text-regime-cautious">
            <AlertTriangle className="h-3 w-3" />
            {sorted[0][0]} at {Math.round(topConcentration * 100)}%
          </span>
        )}
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {sorted.map(([sector, count]) => {
          const pct = total > 0 ? count / total : 0;
          return (
            <div
              key={sector}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px]",
                concentrated && sector === sorted[0][0]
                  ? "border border-regime-cautious/30 bg-regime-cautious/[0.06]"
                  : "bg-muted/30"
              )}
            >
              {/* Mini bar */}
              <div className="h-1.5 rounded-full bg-muted/60 overflow-hidden" style={{ width: 40 }}>
                <div
                  className={cn(
                    "h-full rounded-full",
                    pct > 0.3 ? "bg-accent" : "bg-muted-foreground/40"
                  )}
                  style={{ width: `${Math.max(pct * 100, 10)}%` }}
                />
              </div>
              <span className="font-medium text-foreground/80">{sector}</span>
              <span className="tabular-nums text-muted-foreground">{count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
