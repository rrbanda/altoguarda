"use client";

import { CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface SepaCheckItem {
  id: number;
  label: string;
  passes: boolean;
  actual: string;
  threshold: string;
}

interface SepaChecklistProps {
  criteria: SepaCheckItem[];
  passCount: number;
  totalCount: number;
  templateLabel?: string;
}

export function SepaChecklist({ criteria, passCount, totalCount, templateLabel }: SepaChecklistProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {templateLabel ?? "Entry Template"}
        </h3>
        <span className={cn(
          "rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums",
          passCount >= 7 ? "bg-profit/10 text-profit" :
          passCount >= 5 ? "bg-regime-moderate/10 text-regime-moderate" :
          "bg-loss/10 text-loss"
        )}>
          {passCount}/{totalCount}
        </span>
      </div>
      <div className="rounded-xl border border-border overflow-hidden">
        {criteria.map((c, i) => (
          <div
            key={c.id}
            className={cn(
              "flex items-center gap-3 px-3 py-2 text-xs",
              i < criteria.length - 1 && "border-b border-border/50",
              !c.passes && "bg-loss/[0.03]"
            )}
          >
            {c.passes ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-profit shrink-0" />
            ) : (
              <XCircle className="h-3.5 w-3.5 text-loss shrink-0" />
            )}
            <span className={cn(
              "flex-1 min-w-0",
              c.passes ? "text-foreground/80" : "text-loss"
            )}>
              {c.label}
            </span>
            <span className={cn(
              "tabular-nums text-[10px] shrink-0",
              c.passes ? "text-muted-foreground" : "text-loss/70"
            )}>
              {c.actual}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
