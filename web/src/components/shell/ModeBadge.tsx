"use client";

import { useTradingMode } from "@/providers/TradingModeProvider";
import { cn } from "@/lib/utils";

interface ModeBadgeProps {
  className?: string;
}

export function ModeBadge({ className }: ModeBadgeProps) {
  const { mode, requestModeChange } = useTradingMode();
  const target = mode === "PAPER" ? "LIVE" : "PAPER";

  return (
    <button
      type="button"
      onClick={() => requestModeChange(target)}
      role="status"
      aria-label={`Trading mode: ${mode}. Click to switch to ${target}.`}
      title={`Switch to ${target}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase tracking-widest cursor-pointer transition-all duration-200 active:scale-95",
        mode === "PAPER" &&
          "bg-paper-mode/10 text-paper-mode ring-1 ring-paper-mode/20 hover:bg-paper-mode/20",
        mode === "LIVE" &&
          "bg-live-mode/10 text-live-mode ring-1 ring-live-mode/20 animate-soft-pulse hover:bg-live-mode/20",
        className
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          mode === "PAPER" ? "bg-paper-mode" : "bg-live-mode"
        )}
      />
      {mode}
    </button>
  );
}
