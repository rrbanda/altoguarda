"use client";

import { useMemo, useState } from "react";
import { Activity, List } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePipelineActivity } from "@/lib/hooks/use-pipeline-activity";
import { usePositions } from "@/lib/hooks/use-positions";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";
import { BotStatusCard } from "./BotStatusCard";
import type { PositionSummary } from "./BotStatusCard";
import { BotActivityLog } from "./BotActivityLog";
import { BotCandidateList } from "./BotCandidateList";

type RightTab = "candidates" | "activity";

interface Props {
  scanElement?: React.ReactNode;
  candidates: DiscoverCandidate[];
}

export function BotDashboard({ scanElement, candidates }: Props) {
  const [rightTab, setRightTab] = useState<RightTab>("candidates");
  const { events, counts } = usePipelineActivity(100);
  const { data: posData } = usePositions();

  const positions: PositionSummary[] = useMemo(
    () =>
      (posData?.positions ?? []).map((p) => ({
        symbol: p.symbol,
        unrealizedPnl: p.unrealizedPnl,
        unrealizedPnlPct: p.unrealizedPnlPct,
        currentPrice: p.currentPrice,
        quantity: p.quantity,
      })),
    [posData],
  );

  const sessionPnl = useMemo(() => {
    let total = 0;
    for (const p of posData?.positions ?? []) {
      total += p.unrealizedPnl + p.realizedPnl;
    }
    return total;
  }, [posData]);

  return (
    <>
      <div className="discover-desk__rail bot-rail">
        <BotStatusCard
          events={events}
          counts={counts}
          positions={positions}
          sessionPnl={sessionPnl}
          candidateCount={candidates.length}
        />
      </div>
      <div className="discover-desk__stage">
        {/* Sub-tabs: Candidates | Activity */}
        <div className="bot-panel__tabs">
          <button
            type="button"
            onClick={() => setRightTab("candidates")}
            className={cn("bot-panel__tab", rightTab === "candidates" && "bot-panel__tab--active")}
          >
            <List className="h-3.5 w-3.5" />
            Candidates
            {candidates.length > 0 && (
              <span className={cn(
                "bot-panel__tab-count",
                rightTab === "candidates" && "bot-panel__tab-count--active",
              )}>
                {candidates.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setRightTab("activity")}
            className={cn("bot-panel__tab", rightTab === "activity" && "bot-panel__tab--active")}
          >
            <Activity className="h-3.5 w-3.5" />
            Activity
            {events.length > 0 && (
              <span className={cn(
                "bot-panel__tab-count",
                rightTab === "activity" && "bot-panel__tab-count--active",
              )}>
                {events.length}
              </span>
            )}
          </button>
        </div>

        {/* Tab content */}
        {rightTab === "candidates" ? (
          <BotCandidateList candidates={candidates} scanElement={scanElement} />
        ) : (
          <BotActivityLog events={events} scanElement={scanElement} />
        )}
      </div>
    </>
  );
}
