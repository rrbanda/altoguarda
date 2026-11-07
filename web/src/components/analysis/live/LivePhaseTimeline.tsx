"use client";

import { cn } from "@/lib/utils";
import { Loader2, Check } from "lucide-react";
import { LIVE_PHASES, type PhaseKey } from "../phases";
import type { LivePhaseState } from "@/lib/hooks/use-analysis-stream";

export function LivePhaseTimeline({
  phases,
  currentPhase,
  isComplete,
}: {
  phases: LivePhaseState[];
  currentPhase: PhaseKey | null;
  isComplete: boolean;
}) {
  const completedCount = phases.filter((p) => p.status === "complete").length;
  const totalPhases = LIVE_PHASES.length;
  const progressPct = isComplete ? 100 : (completedCount / totalPhases) * 100;

  return (
    <div className="war-room-timeline">
      <div className="war-room-timeline__bar" aria-hidden>
        <div
          className="war-room-timeline__fill"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      <div className="war-room-timeline__phases">
        {LIVE_PHASES.map((config) => {
          const phaseState = phases.find((p) => p.key === config.key);
          const status = phaseState?.status ?? "pending";
          const isCurrent = currentPhase === config.key && status === "active";

          return (
            <div
              key={config.key}
              className={cn(
                "war-room-phase-cell",
                status === "complete" && "war-room-phase-cell--complete",
                isCurrent && "war-room-phase-cell--active",
                status === "pending" && "war-room-phase-cell--pending"
              )}
              style={
                isCurrent
                  ? ({ "--phase-accent": config.accentColor } as React.CSSProperties)
                  : undefined
              }
            >
              <span className="war-room-phase-cell__icon">
                {status === "complete" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : isCurrent ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <config.icon className="h-3.5 w-3.5" />
                )}
              </span>
              <span className="war-room-phase-cell__label">{config.shortLabel}</span>
              {status === "complete" && phaseState?.tools && phaseState.tools.length > 0 && (
                <span className="war-room-phase-cell__count">
                  {phaseState.tools.length}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
