"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { ArrowUpDown, Clock, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetcher } from "@/lib/api/fetcher";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { CandidateRow } from "./CandidateRow";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";

type StageTab = "triggered" | "setup" | "watchlist" | "all";
type SortKey = "score" | "distance" | "age" | "alpha";

interface Props {
  watchlist: DiscoverCandidate[];
  onDeck: DiscoverCandidate[];
  actionable: DiscoverCandidate[];
  results: DiscoverCandidate[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  scanElement?: React.ReactNode;
  isMechanical: boolean;
  lastScreened: string | null;
}

interface FunnelResponse {
  stages: Record<string, number>;
  linkedProposals: number;
  linkedClosedPositions: number;
  bySetupType: Array<{ setupType: string; winRate: number | null; closed: number }>;
}

const STAGE_TABS: { key: StageTab; label: string }[] = [
  { key: "triggered", label: "Triggered" },
  { key: "setup", label: "Setup" },
  { key: "watchlist", label: "Watchlist" },
  { key: "all", label: "All" },
];

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "score", label: "Score" },
  { key: "distance", label: "Distance" },
  { key: "age", label: "Newest" },
  { key: "alpha", label: "A-Z" },
];

const EMPTY_MESSAGES: Record<StageTab, string> = {
  triggered: "No setups have triggered yet. Move promising stocks forward when they're ready.",
  setup: "No setups forming. Watch for base patterns and pullbacks.",
  watchlist: "Run a scan to fill your watchlist with screened candidates.",
  all: "No candidates yet. Run a scan to screen stocks matching your strategy.",
};

function sortCandidates(list: DiscoverCandidate[], key: SortKey): DiscoverCandidate[] {
  return [...list].sort((a, b) => {
    switch (key) {
      case "score":
        return b.score - a.score;
      case "distance": {
        const da = a.distanceToPivotPct ? Math.abs(parseFloat(a.distanceToPivotPct)) : 999;
        const db = b.distanceToPivotPct ? Math.abs(parseFloat(b.distanceToPivotPct)) : 999;
        return da - db;
      }
      case "age":
        return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
      case "alpha":
        return a.symbol.localeCompare(b.symbol);
      default:
        return 0;
    }
  });
}

function defaultTab(
  isMechanical: boolean,
  actionable: DiscoverCandidate[],
  onDeck: DiscoverCandidate[],
  watchlist: DiscoverCandidate[],
): StageTab {
  if (isMechanical) return "all";
  if (actionable.length > 0) return "triggered";
  if (onDeck.length > 0) return "setup";
  if (watchlist.length > 0) return "watchlist";
  return "all";
}

export function CandidateList({
  watchlist,
  onDeck,
  actionable,
  results,
  selectedId,
  onSelect,
  scanElement,
  isMechanical,
  lastScreened,
}: Props) {
  const [activeTab, setActiveTab] = useState<StageTab>(() =>
    defaultTab(isMechanical, actionable, onDeck, watchlist)
  );
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const [onStrategyOnly, setOnStrategyOnly] = useState(false);

  const allCandidates = useMemo(() => {
    if (isMechanical) return [...results];
    return [...actionable, ...onDeck, ...watchlist];
  }, [actionable, onDeck, watchlist, results, isMechanical]);

  const tabCandidates = useMemo(() => {
    const filter = (c: DiscoverCandidate) => !onStrategyOnly || c.isOnStrategy;
    let list: DiscoverCandidate[];
    switch (activeTab) {
      case "triggered":
        list = actionable;
        break;
      case "setup":
        list = onDeck;
        break;
      case "watchlist":
        list = watchlist;
        break;
      case "all":
      default:
        list = allCandidates;
        break;
    }
    return sortCandidates(list.filter(filter), sortKey);
  }, [activeTab, actionable, onDeck, watchlist, allCandidates, sortKey, onStrategyOnly]);

  const tabCounts: Record<StageTab, number> = {
    triggered: actionable.length,
    setup: onDeck.length,
    watchlist: watchlist.length,
    all: allCandidates.length,
  };

  const { data: funnel } = useSWR<FunnelResponse>("/api/discover/funnel", fetcher, {
    refreshInterval: 0,
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
  });

  const topSetup = funnel?.bySetupType
    ?.filter((s) => s.closed > 0)
    .sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0))[0];

  return (
    <div className="discover-desk__rail flex flex-col">
      {/* Stage tabs */}
      <div className="stage-tabs">
        {STAGE_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={cn("stage-tab", activeTab === tab.key && "stage-tab--active")}
          >
            {tab.label}
            <span className={cn("stage-tab__count", activeTab === tab.key && "stage-tab__count--active")}>
              {tabCounts[tab.key]}
            </span>
          </button>
        ))}
      </div>

      {/* Sort + Filter controls */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30 text-[10px]">
        <ArrowUpDown className="h-3 w-3 text-muted-foreground shrink-0" />
        {SORT_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setSortKey(opt.key)}
            className={cn(
              "rounded px-1.5 py-0.5 font-medium transition-colors",
              sortKey === opt.key
                ? "bg-accent/10 text-accent"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {opt.label}
          </button>
        ))}
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setOnStrategyOnly(!onStrategyOnly)}
          title={onStrategyOnly ? "Show all" : "On-strategy only"}
          className={cn(
            "rounded p-1 transition-colors",
            onStrategyOnly
              ? "bg-accent/10 text-accent"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Filter className="h-3 w-3" />
        </button>
      </div>

      {lastScreened && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] text-muted-foreground border-b border-border/20">
          <Clock className="h-3 w-3" />
          <span>Screened <TimeAgo timestamp={lastScreened} /></span>
        </div>
      )}

      {scanElement}

      {/* Candidate rows */}
      <div className="flex-1 overflow-y-auto">
        {tabCandidates.length === 0 ? (
          <div className="p-4 text-center text-xs text-muted-foreground">
            {EMPTY_MESSAGES[activeTab]}
          </div>
        ) : (
          tabCandidates.map((c) => (
            <CandidateRow
              key={c.id}
              candidate={c}
              isSelected={c.id === selectedId}
              onClick={() => onSelect(c.id)}
              showStage={activeTab === "all"}
            />
          ))
        )}
      </div>

      {/* Pipeline summary footer */}
      <div className="rail-footer">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="tabular-nums">
            <span className="font-bold text-foreground">{allCandidates.length}</span> screened
          </span>
          <span className="text-border">&rarr;</span>
          <span className="tabular-nums">
            <span className="font-bold text-foreground">{onDeck.length}</span> setups
          </span>
          <span className="text-border">&rarr;</span>
          <span className="tabular-nums">
            <span className="font-bold text-profit">{actionable.length}</span> triggered
          </span>
          {funnel && (
            <>
              <span className="text-border">·</span>
              <span>
                <span className="font-bold tabular-nums text-foreground">{funnel.stages.EXECUTED ?? 0}</span> active
              </span>
              {funnel.linkedProposals > 0 && (
                <>
                  <span className="text-border">·</span>
                  <span>
                    <span className="font-bold tabular-nums text-foreground">{funnel.linkedProposals}</span> linked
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
