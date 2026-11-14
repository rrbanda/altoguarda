"use client";

import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/Card";
import { Lightbulb, ChevronRight } from "lucide-react";

interface LatestInsightProps {
  lesson: string | null;
  symbol: string | null;
  setupType: string | null;
  rMultiple: string | null;
  thesisOutcome: string | null;
}

export function LatestInsight({
  lesson,
  symbol,
  setupType,
  rMultiple,
  thesisOutcome,
}: LatestInsightProps) {
  if (!lesson) {
    return (
      <Card variant="glass" className="p-4 h-full" noHover>
        <CardTitle>
          <Lightbulb className="h-3.5 w-3.5" />
          Latest Insight
        </CardTitle>
        <p className="mt-3 text-xs text-muted-foreground italic">
          No trade reflections yet — insights appear after your first settled trade.
        </p>
      </Card>
    );
  }

  return (
    <Card variant="glass" className="p-4" noHover>
      <div className="flex items-center justify-between">
        <CardTitle>
          <Lightbulb className="h-3.5 w-3.5" />
          Latest Insight
        </CardTitle>
        <Link
          href="/reflections"
          className="text-[10px] font-medium text-accent hover:underline inline-flex items-center gap-0.5"
        >
          All <ChevronRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="mt-3 rounded-lg bg-accent/5 border border-accent/10 px-3 py-2.5">
        <p className="text-xs leading-relaxed">{lesson}</p>
      </div>

      {(symbol || setupType || rMultiple) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
          {symbol && (
            <span className="font-medium text-foreground">{symbol}</span>
          )}
          {setupType && (
            <span className="rounded bg-muted/60 px-1.5 py-0.5">
              {setupType}
            </span>
          )}
          {rMultiple && (
            <span className="tabular-nums">
              {parseFloat(rMultiple) >= 0 ? "+" : ""}
              {parseFloat(rMultiple).toFixed(1)}R
            </span>
          )}
          {thesisOutcome && (
            <span className="capitalize">{thesisOutcome.toLowerCase()}</span>
          )}
        </div>
      )}
    </Card>
  );
}
