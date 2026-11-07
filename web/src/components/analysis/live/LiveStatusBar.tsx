"use client";

import { StopCircle, Wifi, WifiOff } from "lucide-react";
import { LIVE_PHASES, type PhaseKey } from "../phases";

function formatElapsed(s: number) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
}

function estimateRemaining(
  currentPhase: PhaseKey | null,
  completedCount: number,
  elapsedSeconds: number
): string | null {
  if (!currentPhase) return null;
  const remaining = LIVE_PHASES.slice(completedCount);
  const totalEstimate = remaining.reduce((s, p) => s + p.estimatedDurationSec, 0);
  if (totalEstimate <= 0) return null;
  const currentConfig = LIVE_PHASES.find((p) => p.key === currentPhase);
  const currentEstimate = currentConfig?.estimatedDurationSec ?? 30;
  const phaseElapsed = elapsedSeconds - (completedCount > 0 ? completedCount * 35 : 0);
  const remaining_sec = Math.max(0, totalEstimate - Math.max(0, phaseElapsed));
  if (remaining_sec <= 0) return null;
  return `~${formatElapsed(remaining_sec)} remaining`;
}

export function LiveStatusBar({
  elapsedSeconds,
  currentPhase,
  completedCount,
  isConnected,
  isComplete,
  onCancel,
}: {
  elapsedSeconds: number;
  currentPhase: PhaseKey | null;
  completedCount: number;
  isConnected: boolean;
  isComplete: boolean;
  onCancel?: () => void;
}) {
  const currentConfig = currentPhase
    ? LIVE_PHASES.find((p) => p.key === currentPhase)
    : null;

  const estimate = isComplete
    ? null
    : estimateRemaining(currentPhase, completedCount, elapsedSeconds);

  return (
    <div className="war-room-status">
      <div className="war-room-status__left">
        <span className="war-room-status__indicator">
          {isConnected ? (
            <Wifi className="h-3 w-3 text-gain" />
          ) : (
            <WifiOff className="h-3 w-3 text-muted-foreground" />
          )}
        </span>
        <span className="war-room-status__elapsed tabular-nums">
          {formatElapsed(elapsedSeconds)}
        </span>
        {currentConfig && !isComplete && (
          <>
            <span className="war-room-status__sep">·</span>
            <span className="war-room-status__phase">{currentConfig.label}</span>
          </>
        )}
        {estimate && (
          <>
            <span className="war-room-status__sep">·</span>
            <span className="war-room-status__eta">{estimate}</span>
          </>
        )}
      </div>
      {onCancel && !isComplete && (
        <button
          type="button"
          onClick={onCancel}
          className="war-room-status__cancel"
        >
          <StopCircle className="h-3.5 w-3.5" />
          Stop
        </button>
      )}
    </div>
  );
}
