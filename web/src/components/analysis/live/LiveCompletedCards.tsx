"use client";

import { Check } from "lucide-react";
import { LIVE_PHASES, type PhaseKey } from "../phases";
import type { LivePhaseState } from "@/lib/hooks/use-analysis-stream";

function summaryFromBuffer(buffer: string | undefined): string {
  if (!buffer) return "";
  const lines = buffer.split(/[.\n]/).filter((l) => l.trim().length > 10);
  return lines[0]?.trim().slice(0, 120) ?? "";
}

export function LiveCompletedCards({
  phases,
  phaseWritingBuffers,
}: {
  phases: LivePhaseState[];
  phaseWritingBuffers: Partial<Record<PhaseKey, string>>;
}) {
  const completedPhases = LIVE_PHASES.filter((config) => {
    const p = phases.find((s) => s.key === config.key);
    return p?.status === "complete";
  });

  if (completedPhases.length === 0) return null;

  return (
    <div className="war-room-completed">
      <div className="war-room-completed__header">
        <span className="text-xs font-medium text-muted-foreground">
          Completed ({completedPhases.length}/{LIVE_PHASES.length})
        </span>
      </div>
      <div className="war-room-completed__grid">
        {completedPhases.map((config) => {
          const Icon = config.icon;
          const summary = summaryFromBuffer(phaseWritingBuffers[config.key]);
          const phaseState = phases.find((p) => p.key === config.key);
          const toolCount = phaseState?.tools.length ?? 0;

          return (
            <div
              key={config.key}
              className="war-room-completed__card"
              style={{ "--phase-accent": config.accentColor } as React.CSSProperties}
            >
              <div className="war-room-completed__card-header">
                <Icon className="h-3.5 w-3.5" style={{ color: config.accentColor }} />
                <span className="war-room-completed__card-name">{config.shortLabel}</span>
                <Check className="h-3 w-3 text-gain ml-auto" />
              </div>
              {summary && (
                <p className="war-room-completed__card-summary">{summary}</p>
              )}
              {toolCount > 0 && (
                <span className="war-room-completed__card-tools">
                  {toolCount} tool{toolCount !== 1 ? "s" : ""} used
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
