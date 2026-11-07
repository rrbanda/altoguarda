"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { AlertTriangle } from "lucide-react";
import { useAnalysisStream } from "@/lib/hooks/use-analysis-stream";
import { LIVE_PHASES } from "./phases";
import { LivePhaseTimeline } from "./live/LivePhaseTimeline";
import { LiveActivePanel } from "./live/LiveActivePanel";
import { LiveCompletedCards } from "./live/LiveCompletedCards";
import { LiveStatusBar } from "./live/LiveStatusBar";
import { LiveConvictionReveal } from "./live/LiveConvictionReveal";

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
  const [showReveal, setShowReveal] = useState(false);

  useEffect(() => {
    if (handedOff.current) return;
    if (stream.isComplete && stream.completeMeta) {
      setShowReveal(true);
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

  const handleRevealFinished = useCallback(() => {
    if (handedOff.current) return;
    handedOff.current = true;
    onTerminal?.({
      kind: "complete",
      runId: stream.completeMeta?.runId ?? runId,
      convictionRating: stream.completeMeta?.convictionRating,
      status: stream.completeMeta?.status,
    });
  }, [stream.completeMeta, runId, onTerminal]);

  const completedCount = stream.phases.filter((p) => p.status === "complete").length;

  return (
    <div className="war-room">
      {/* Header */}
      <div className="war-room__header">
        <div>
          <h2 className="text-lg font-bold text-foreground tracking-tight">
            {stream.isComplete ? `${symbol} — Analysis Complete` : `Briefing ${symbol}`}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {stream.error
              ? "Run failed — see error below"
              : stream.isComplete
                ? "Preparing verdict…"
                : stream.isConnected
                  ? stream.currentPhase
                    ? `AI committee deliberating · Phase ${completedCount + 1} of ${LIVE_PHASES.length}`
                    : "Connected · assembling context"
                  : "Connecting to analysis stream…"}
          </p>
        </div>
      </div>

      {/* Phase Timeline */}
      <LivePhaseTimeline
        phases={stream.phases}
        currentPhase={stream.currentPhase}
        isComplete={stream.isComplete}
      />

      {/* Main Active Panel */}
      {!stream.error && !showReveal && (
        <LiveActivePanel stream={stream} />
      )}

      {/* Completed Phase Cards */}
      {completedCount > 0 && !showReveal && (
        <LiveCompletedCards
          phases={stream.phases}
          phaseWritingBuffers={stream.phaseWritingBuffers}
        />
      )}

      {/* Error Display */}
      {stream.error && (
        <div className="war-room__error">
          <div className="rounded-lg border border-loss/20 bg-loss/5 px-4 py-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-loss shrink-0" />
              <p className="text-xs text-loss">{stream.error}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground text-center mt-2">
            Failed runs stay in Recent — open the run and choose Re-run.
          </p>
        </div>
      )}

      {/* Conviction Reveal Animation */}
      {showReveal && stream.completeMeta && (
        <LiveConvictionReveal
          symbol={symbol}
          meta={stream.completeMeta}
          onFinished={handleRevealFinished}
        />
      )}

      {/* Status Bar */}
      <LiveStatusBar
        elapsedSeconds={stream.elapsedSeconds}
        currentPhase={stream.currentPhase}
        completedCount={completedCount}
        isConnected={stream.isConnected}
        isComplete={stream.isComplete}
        onCancel={onCancel}
      />
    </div>
  );
}
