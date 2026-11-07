"use client";

import { useState } from "react";
import { Power, Download, FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  killSwitchActive: boolean;
  onKillSwitchClick: () => void;
  onWhatIfClick: () => void;
  onSnapshot: () => void;
  snapshotLoading: boolean;
}

export function RiskActionBar({ killSwitchActive, onKillSwitchClick, onWhatIfClick, onSnapshot, snapshotLoading }: Props) {
  return (
    <div className="risk-action-bar">
      {/* What-If */}
      <button
        type="button"
        onClick={onWhatIfClick}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors active:scale-[0.98]"
      >
        <FlaskConical className="h-3 w-3" />
        What-If
      </button>

      <div className="risk-command-bar__divider" />

      {/* Capture snapshot */}
      <button
        type="button"
        onClick={onSnapshot}
        disabled={snapshotLoading}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
          snapshotLoading ? "cursor-not-allowed text-muted-foreground/50" : "text-muted-foreground hover:text-foreground active:scale-[0.98]"
        )}
      >
        <Download className="h-3 w-3" />
        {snapshotLoading ? "Capturing..." : "Snapshot"}
      </button>

      <div className="flex-1" />

      {/* Kill switch */}
      <button
        type="button"
        onClick={onKillSwitchClick}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all",
          killSwitchActive
            ? "bg-loss/15 text-loss border border-loss/30 hover:bg-loss/25"
            : "text-muted-foreground hover:text-loss hover:bg-loss/10 active:scale-[0.98]"
        )}
      >
        <Power className="h-3.5 w-3.5" />
        {killSwitchActive ? "Kill Switch ACTIVE" : "Kill Switch"}
      </button>
    </div>
  );
}
