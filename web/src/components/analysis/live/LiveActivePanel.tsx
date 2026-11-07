"use client";

import { LIVE_PHASES, type PhaseKey } from "../phases";
import type { AnalysisStreamState } from "@/lib/hooks/use-analysis-stream";
import { AnalystPersonaCard } from "./AnalystPersonaCard";
import { ToolActivityFeed } from "./ToolActivityFeed";
import { ThinkingStream } from "./ThinkingStream";
import { EarlyFindings } from "./EarlyFindings";
import { LiveDebateTheater } from "./LiveDebateTheater";
import { LiveRiskConsole } from "./LiveRiskConsole";

export function LiveActivePanel({ stream }: { stream: AnalysisStreamState }) {
  const { currentPhase } = stream;

  if (!currentPhase) {
    return (
      <div className="war-room-active war-room-active--waiting">
        <div className="war-room-active__waiting-text">
          <div className="war-room-active__pulse" />
          <p className="text-sm text-muted-foreground">
            Assembling context and initializing the analyst committee…
          </p>
        </div>
      </div>
    );
  }

  const config = LIVE_PHASES.find((p) => p.key === currentPhase);
  if (!config) return null;

  const phaseState = stream.phases.find((p) => p.key === currentPhase);
  const isActive = phaseState?.status === "active";

  if (currentPhase === "debate") {
    return (
      <div className="war-room-active">
        <AnalystPersonaCard phase={config} isActive={isActive} />
        <LiveDebateTheater
          writingBuffer={stream.phaseWritingBuffers.debate}
          currentWriting={stream.agentWriting}
        />
        <ThinkingStream
          thinkingLog={stream.thinkingLog}
          currentThinking={stream.agentThinking}
        />
      </div>
    );
  }

  if (currentPhase === "risk") {
    return (
      <div className="war-room-active">
        <AnalystPersonaCard phase={config} isActive={isActive} />
        <LiveRiskConsole
          writingBuffer={stream.phaseWritingBuffers.risk}
          currentWriting={stream.agentWriting}
        />
        <ThinkingStream
          thinkingLog={stream.thinkingLog}
          currentThinking={stream.agentThinking}
        />
      </div>
    );
  }

  return (
    <div className="war-room-active">
      <AnalystPersonaCard phase={config} isActive={isActive} />
      <div className="war-room-active__panels">
        <div className="war-room-active__left">
          <ToolActivityFeed tools={phaseState?.tools ?? []} />
        </div>
        <div className="war-room-active__right">
          <ThinkingStream
            thinkingLog={stream.thinkingLog}
            currentThinking={stream.agentThinking}
          />
          <EarlyFindings
            phaseWritingBuffers={stream.phaseWritingBuffers}
            currentPhase={currentPhase}
            currentWriting={stream.agentWriting}
          />
        </div>
      </div>
    </div>
  );
}
