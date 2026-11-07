"use client";

import { Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import type { TradeReflection } from "@/lib/hooks/use-reflections";
import { thesisOutcomeConfig, rMultipleColor, formatR } from "./helpers";

interface Props {
  reflections: TradeReflection[];
  setupFilter?: string | null;
}

export function LessonLibrary({ reflections, setupFilter }: Props) {
  let lessons = reflections.filter((r) => r.status === "SETTLED" && r.lesson);

  if (setupFilter) {
    lessons = lessons.filter((r) => r.setupType === setupFilter);
  }

  lessons = lessons.slice(0, 8);

  if (lessons.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Lightbulb className="h-4 w-4 text-amber-500" />
        <h3 className="text-sm font-bold">Lesson Library</h3>
        <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
          {lessons.length} lessons
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {lessons.map((r) => {
          const outcomeConfig = thesisOutcomeConfig(r.thesisOutcome);
          const Icon = outcomeConfig.icon;
          return (
            <div
              key={r.id}
              className={cn(
                "rounded-xl border p-3 space-y-2",
                outcomeConfig.border,
                outcomeConfig.bg
              )}
            >
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-foreground/10 px-1.5 py-0.5 text-[10px] font-bold">
                  {r.symbol}
                </span>
                {r.setupType && (
                  <span className="text-[10px] text-muted-foreground">
                    {r.setupType}
                  </span>
                )}
                <span
                  className={cn(
                    "ml-auto flex items-center gap-1 text-[10px] font-semibold",
                    outcomeConfig.color
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {outcomeConfig.label}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-foreground/80 line-clamp-3">
                {r.lesson}
              </p>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className={cn("font-bold tabular-nums", rMultipleColor(r.rMultiple))}>
                  {formatR(r.rMultiple)}
                </span>
                <span>·</span>
                <span>{r.tradeDate}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
