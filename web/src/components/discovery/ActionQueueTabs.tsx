"use client";

import { Target, Eye, Clock, FastForward, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export type QueueFilter = "ALL" | "ACTIONABLE" | "SETTING_UP" | "EARLY_STAGE" | "EXTENDED" | "DAMAGED";

interface ActionQueueTabsProps {
  activeFilter: QueueFilter;
  onFilterChange: (filter: QueueFilter) => void;
  counts: Record<QueueFilter, number>;
}

const QUEUE_CONFIG: Array<{
  key: QueueFilter;
  label: string;
  icon: React.ElementType;
  activeClass: string;
  dotClass: string;
}> = [
  { key: "ALL", label: "All", icon: Target, activeClass: "bg-accent/10 text-accent border-accent/30", dotClass: "" },
  { key: "ACTIONABLE", label: "Actionable", icon: Target, activeClass: "bg-profit/10 text-profit border-profit/30", dotClass: "bg-profit" },
  { key: "SETTING_UP", label: "Setting Up", icon: Eye, activeClass: "bg-accent/10 text-accent border-accent/30", dotClass: "bg-accent" },
  { key: "EARLY_STAGE", label: "Early", icon: Clock, activeClass: "bg-muted text-foreground border-border", dotClass: "bg-muted-foreground" },
  { key: "EXTENDED", label: "Extended", icon: FastForward, activeClass: "bg-regime-cautious/10 text-regime-cautious border-regime-cautious/30", dotClass: "bg-regime-cautious" },
];

export function ActionQueueTabs({ activeFilter, onFilterChange, counts }: ActionQueueTabsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {QUEUE_CONFIG.map(({ key, label, icon: Icon, activeClass, dotClass }) => {
        const count = counts[key] ?? 0;
        const isActive = activeFilter === key;
        if (key !== "ALL" && count === 0) return null;

        return (
          <button
            key={key}
            onClick={() => onFilterChange(key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all tap-scale",
              isActive
                ? activeClass
                : "border-border/50 text-muted-foreground hover:bg-muted/30 hover:text-foreground"
            )}
          >
            {dotClass && (
              <span className={cn("h-1.5 w-1.5 rounded-full", dotClass, isActive && key === "ACTIONABLE" && "animate-soft-pulse")} />
            )}
            {label}
            <span className={cn(
              "rounded-full px-1.5 py-0 text-[10px] font-bold tabular-nums",
              isActive ? "bg-white/10" : "bg-muted/50"
            )}>
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
