"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import { PipelineRailSection } from "./PipelineRailSection";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

interface Props {
  actionable: DiscoverCandidate[];
  onDeck: DiscoverCandidate[];
  watchlist: DiscoverCandidate[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  scanElement?: React.ReactNode;
}

interface FunnelResponse {
  stages: Record<string, number>;
  linkedProposals: number;
  linkedClosedPositions: number;
  bySetupType: Array<{ setupType: string; winRate: number | null; closed: number }>;
}

export function PipelineRail({
  actionable,
  onDeck,
  watchlist,
  selectedId,
  onSelect,
  scanElement,
}: Props) {
  const { data: rs } = useRegimeStrategy();
  const preferredSetups = rs?.preferredSetupTypes;

  const { data: funnel } = useSWR<FunnelResponse>("/api/discover/funnel", fetcher, {
    refreshInterval: 0,
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
  });

  const topSetup = funnel?.bySetupType
    ?.filter((s) => s.closed > 0)
    .sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0))[0];

  return (
    <div className="discover-desk__rail">
      {scanElement}

      <PipelineRailSection
        stage="ACTIONABLE"
        title="Actionable"
        candidates={actionable}
        selectedId={selectedId}
        onSelect={onSelect}
        defaultExpanded
        preferredSetups={preferredSetups}
      />
      <PipelineRailSection
        stage="ON_DECK"
        title="On Deck"
        candidates={onDeck}
        selectedId={selectedId}
        onSelect={onSelect}
        defaultExpanded
        preferredSetups={preferredSetups}
      />
      <PipelineRailSection
        stage="WATCHLIST"
        title="Qualified"
        candidates={watchlist}
        selectedId={selectedId}
        onSelect={onSelect}
        defaultExpanded={watchlist.length <= 8}
        preferredSetups={preferredSetups}
      />

      {funnel && (
        <div className="rail-footer">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Done <span className="font-bold tabular-nums text-foreground">{funnel.stages.EXECUTED ?? 0}</span>
            </span>
            <span className="text-border">·</span>
            <span>
              Linked <span className="font-bold tabular-nums text-foreground">{funnel.linkedProposals}</span>
            </span>
            {funnel.linkedClosedPositions > 0 && (
              <>
                <span className="text-border">·</span>
                <span>
                  Closed <span className="font-bold tabular-nums text-foreground">{funnel.linkedClosedPositions}</span>
                </span>
              </>
            )}
            {topSetup && topSetup.winRate != null && (
              <>
                <span className="text-border">·</span>
                <span>
                  Best <span className="font-semibold text-foreground">{topSetup.setupType}</span>{" "}
                  <span className="tabular-nums text-profit">{topSetup.winRate}%</span>
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
