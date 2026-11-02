"use client";

import { Radar, Target, TrendingUp, Clock, Zap } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { cn, regimeBgColor } from "@/lib/utils";

interface ScanHeroBannerProps {
  candidateCount: number;
  actionableCount: number;
  topScore: number;
  topSymbol: string;
  regime: string | null;
  scanTime: string;
  triggeredBy: string | null;
  scanDurationMs: number | null;
}

export function ScanHeroBanner({
  candidateCount,
  actionableCount,
  topScore,
  topSymbol,
  regime,
  scanTime,
  triggeredBy,
  scanDurationMs,
}: ScanHeroBannerProps) {
  return (
    <Card className="p-0 overflow-hidden bg-gradient-to-r from-accent/[0.04] via-transparent to-profit/[0.03] border-accent/20" noHover>
      <div className="p-5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="rounded-xl bg-accent/10 p-3">
            <Radar className="h-7 w-7 text-accent" />
          </div>
          <div>
            <h2 className="text-base font-bold">
              <span className="gradient-text">{candidateCount} Candidates</span>
              {actionableCount > 0 && (
                <span className="text-profit ml-2 text-sm font-semibold">
                  · {actionableCount} Actionable
                </span>
              )}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {regime && (
                <span className={cn("font-medium mr-2", regimeBgColor(regime).split(" ")[1])}>
                  {regime.replace("_", " ")}
                </span>
              )}
              Scanned {scanTime}
              {triggeredBy && ` · ${triggeredBy}`}
              {scanDurationMs && ` · ${(scanDurationMs / 1000).toFixed(0)}s`}
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-6">
          {/* Top score */}
          <div className="text-right">
            <p className={cn(
              "text-2xl font-bold tabular-nums",
              topScore >= 80 ? "text-profit text-glow-profit" :
              topScore >= 60 ? "text-foreground" : "text-muted-foreground"
            )}>
              {topScore}
            </p>
            <p className="text-[10px] text-muted-foreground">Top Score</p>
          </div>
          {/* Top symbol */}
          <div className="text-right">
            <p className="text-lg font-bold">{topSymbol}</p>
            <p className="text-[10px] text-muted-foreground">Top Pick</p>
          </div>
        </div>
      </div>
    </Card>
  );
}
