"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, Loader2, StopCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAnalysisStream } from "@/lib/hooks/use-analysis-stream";
import { LIVE_PHASES, trimEphemeralLine } from "./phases";

export function BriefLive({
  symbol,
  runId,
  onCancel,
  onTerminal,
}: {
  symbol: string;
  runId?: string | null;
  onCancel?: () => void;
  onTerminal?: (result: {
    kind: "complete" | "error";
    runId?: string | null;
    convictionRating?: string | null;
    status?: string;
    error?: string | null;
  }) => void;
}) {
  const stream = useAnalysisStream(symbol);
  const handedOff = useRef(false);

  useEffect(() => {
    if (handedOff.current) return;
    if (stream.isComplete) {
      handedOff.current = true;
      onTerminal?.({
        kind: "complete",
        runId: stream.completeMeta?.runId ?? runId,
        convictionRating: stream.completeMeta?.convictionRating,
        status: stream.completeMeta?.status,
      });
      return;
    }
    if (stream.error) {
      handedOff.current = true;
      onTerminal?.({
        kind: "error",
        runId,
        error: stream.error,
      });
    }
  }, [stream.isComplete, stream.error, stream.completeMeta, runId, onTerminal]);

  const totalPhases = LIVE_PHASES.length;
  const completedCount = stream.phases.filter((p) => p.status === "complete").length;
  const progressPct = (completedCount / totalPhases) * 100;
  const active = LIVE_PHASES.find((p) => p.key === stream.currentPhase);

  const formatElapsed = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
  };

  const ephemeralLine = stream.agentThinking
    ? trimEphemeralLine(stream.agentThinking)
    : stream.agentWriting
      ? trimEphemeralLine(stream.agentWriting)
      : stream.lastToolPreview
        ? trimEphemeralLine(stream.lastToolPreview)
        : null;

  return (
    <div className="analysis-brief-live animate-fade-up">
      <div className="analysis-live-header">
        <div>
          <h2 className="text-lg font-bold text-foreground tracking-tight">
            {stream.isComplete ? `${symbol} complete` : `Briefing ${symbol}`}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {stream.error
              ? "Run failed — see error below"
              : stream.isComplete
                ? stream.completeMeta?.status === "REVIEW"
                  ? "Persisted as REVIEW — opening brief…"
                  : "Persisted — opening brief…"
                : stream.isConnected
                  ? active
                    ? `${active.label} · ${active.description}`
                    : "Connected · waiting for first phase"
                  : "Waiting for analysis.started…"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold tabular-nums text-muted-foreground">
            {formatElapsed(stream.elapsedSeconds)}
          </span>
          {onCancel && !stream.isComplete && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-loss/30 bg-loss/5 px-3 py-1.5 text-xs font-semibold text-loss transition-colors hover:bg-loss/10 tap-scale"
              title="Stop analysis"
            >
              <StopCircle className="h-3.5 w-3.5" />
              Stop
            </button>
          )}
        </div>
      </div>

      <div className="analysis-progress">
        <div className="analysis-progress__bar" aria-hidden>
          <div
            className="analysis-progress__fill"
            style={{ width: `${stream.isComplete ? 100 : progressPct}%` }}
          />
        </div>
        <ol className="analysis-progress__steps">
          {LIVE_PHASES.map((phase) => {
            const phaseState = stream.phases.find((p) => p.key === phase.key);
            const status = phaseState?.status ?? "pending";
            const isCurrent = stream.currentPhase === phase.key && status === "active";
            return (
              <li
                key={phase.key}
                className={cn(
                  "analysis-progress__step",
                  status === "complete" && "analysis-progress__step--done",
                  isCurrent && "analysis-progress__step--active",
                  status === "pending" && "analysis-progress__step--pending"
                )}
              >
                <span className="analysis-progress__dot" aria-hidden>
                  {status === "complete" ? (
                    "✓"
                  ) : isCurrent ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    ""
                  )}
                </span>
                <span className="analysis-progress__label">{phase.shortLabel}</span>
              </li>
            );
          })}
        </ol>
        {ephemeralLine && !stream.isComplete && !stream.error && (
          <p className="analysis-live-think">{ephemeralLine}</p>
        )}
      </div>

      {stream.error && (
        <div className="space-y-2">
          <div className="rounded-lg border border-loss/20 bg-loss/5 px-4 py-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-loss shrink-0" />
              <p className="text-xs text-loss">{stream.error}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground text-center">
            Failed runs stay in Recent — open the run and choose Re-run.
          </p>
        </div>
      )}
    </div>
  );
}
