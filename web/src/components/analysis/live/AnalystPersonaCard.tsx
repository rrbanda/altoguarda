"use client";

import { Loader2 } from "lucide-react";
import type { PhaseConfig } from "../phases";

export function AnalystPersonaCard({
  phase,
  isActive,
}: {
  phase: PhaseConfig;
  isActive: boolean;
}) {
  const Icon = phase.icon;

  return (
    <div
      className="war-room-persona"
      style={{ "--phase-accent": phase.accentColor } as React.CSSProperties}
    >
      <div className="war-room-persona__icon-wrap">
        <Icon className="h-8 w-8" style={{ color: phase.accentColor }} />
        {isActive && (
          <Loader2
            className="war-room-persona__spinner h-3 w-3 animate-spin"
            style={{ color: phase.accentColor }}
          />
        )}
      </div>
      <div className="war-room-persona__info">
        <h3 className="war-room-persona__name">{phase.persona}</h3>
        <p className="war-room-persona__role">{phase.personaDescription}</p>
      </div>
    </div>
  );
}
