"use client";

import { useMemo, useState } from "react";
import { Activity, List } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePipelineActivity } from "@/lib/hooks/use-pipeline-activity";
import { usePersistedAnalysisRuns } from "@/lib/hooks/use-analysis";
import { AnalysisBotStatusCard } from "./AnalysisBotStatusCard";
import { BotRunsList } from "./BotRunsList";
import { BotAnalysisActivityLog } from "./BotAnalysisActivityLog";
import type { DiscoverPick } from "./AnalysisCommandBar";

type RightTab = "runs" | "activity";

interface Props {
  pipelineCandidates?: DiscoverPick[];
  strategyName?: string;
}

export function AnalysisBotDashboard({ pipelineCandidates = [], strategyName }: Props) {
  const [rightTab, setRightTab] = useState<RightTab>("runs");
  const { events } = usePipelineActivity(100);
  const { data: runsData } = usePersistedAnalysisRuns();

  const botRuns = useMemo(
    () =>
      (runsData?.runs ?? []).filter(
        (r) => r.source === "bot",
      ),
    [runsData],
  );

  const analysisEventCount = useMemo(
    () => events.filter((e) => e.type === "analysis").length,
    [events],
  );

  const analyzedSymbols = useMemo(
    () => new Set(botRuns.map((r) => r.symbol)),
    [botRuns],
  );

  const pendingCandidates = useMemo(
    () => pipelineCandidates.filter((c) => !analyzedSymbols.has(c.symbol)),
    [pipelineCandidates, analyzedSymbols],
  );

  return (
    <>
      <div className="analysis-bot-rail">
        <AnalysisBotStatusCard
          botRuns={botRuns}
          pipelineCount={pipelineCandidates.length}
          pendingCount={pendingCandidates.length}
          strategyName={strategyName}
        />
      </div>
      <div className="analysis-bot-stage">
        {/* Sub-tabs: Runs | Activity */}
        <div className="bot-panel__tabs">
          <button
            type="button"
            onClick={() => setRightTab("runs")}
            className={cn(
              "bot-panel__tab",
              rightTab === "runs" && "bot-panel__tab--active",
            )}
          >
            <List className="h-3.5 w-3.5" />
            Runs
            {botRuns.length > 0 && (
              <span
                className={cn(
                  "bot-panel__tab-count",
                  rightTab === "runs" && "bot-panel__tab-count--active",
                )}
              >
                {botRuns.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setRightTab("activity")}
            className={cn(
              "bot-panel__tab",
              rightTab === "activity" && "bot-panel__tab--active",
            )}
          >
            <Activity className="h-3.5 w-3.5" />
            Activity
            {analysisEventCount > 0 && (
              <span
                className={cn(
                  "bot-panel__tab-count",
                  rightTab === "activity" && "bot-panel__tab-count--active",
                )}
              >
                {analysisEventCount}
              </span>
            )}
          </button>
        </div>

        {/* Tab content */}
        {rightTab === "runs" ? (
          <BotRunsList
            runs={botRuns}
            pipelineCount={pipelineCandidates.length}
            pendingCandidates={pendingCandidates}
            strategyName={strategyName}
          />
        ) : (
          <BotAnalysisActivityLog events={events} />
        )}
      </div>
    </>
  );
}
