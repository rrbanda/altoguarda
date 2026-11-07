"use client";

import { useState } from "react";
import { HeroMetrics } from "./HeroMetrics";
import { AttentionQueue, type AttentionItem } from "./AttentionQueue";
import { PositionsGlance, type GlancePosition } from "./PositionsGlance";
import { MarketPulse } from "./MarketPulse";
import { DiscoverFunnel } from "./DiscoverFunnel";
import { LatestInsight } from "./LatestInsight";
import { LiveFeed } from "./LiveFeed";
import { cn } from "@/lib/utils";
import type { CircuitBreaker } from "@/types/trading";
import type { BrokerQuote } from "@/lib/broker/types";
import { BarChart3, Rss } from "lucide-react";

interface CommandCenterProps {
  equity: number;
  todayPnl: number;
  todayPnlPct: number;
  heatCurrent: number;
  heatMax: number;
  winRate: number | null;
  avgR: number | null;
  totalTrades: number | null;

  attentionItems: AttentionItem[];
  positions: GlancePosition[];

  regime: string;
  spyQuote: BrokerQuote | null;
  qqqQuote: BrokerQuote | null;
  vixLevel: number | null;
  circuitBreakers: CircuitBreaker[];

  pipelineWatchlist: number;
  pipelineOnDeck: number;
  pipelineActionable: number;

  latestLesson: string | null;
  latestLessonSymbol: string | null;
  latestLessonSetupType: string | null;
  latestLessonR: string | null;
  latestLessonOutcome: string | null;
}

export type { AttentionItem, GlancePosition };

type RightTab = "market" | "feed";

export function CommandCenter(props: CommandCenterProps) {
  const [rightTab, setRightTab] = useState<RightTab>("market");

  return (
    <div className="flex flex-col gap-6 p-4 lg:p-6 animate-fade-up">
      <HeroMetrics
        equity={props.equity}
        todayPnl={props.todayPnl}
        todayPnlPct={props.todayPnlPct}
        heatCurrent={props.heatCurrent}
        heatMax={props.heatMax}
        winRate={props.winRate}
        avgR={props.avgR}
        totalTrades={props.totalTrades}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">
        {/* Left column — attention + positions */}
        <div className="space-y-6">
          <AttentionQueue items={props.attentionItems} />
          <PositionsGlance positions={props.positions} />
        </div>

        {/* Right column — tabbed: Market | Feed */}
        <div className="space-y-4">
          <div className="flex gap-1 rounded-lg bg-muted/50 p-1">
            <TabButton
              active={rightTab === "market"}
              onClick={() => setRightTab("market")}
              icon={BarChart3}
              label="Market"
            />
            <TabButton
              active={rightTab === "feed"}
              onClick={() => setRightTab("feed")}
              icon={Rss}
              label="Feed"
            />
          </div>

          {rightTab === "market" ? (
            <div className="space-y-4 animate-fade-up">
              <MarketPulse
                regime={props.regime}
                spyQuote={props.spyQuote}
                qqqQuote={props.qqqQuote}
                vixLevel={props.vixLevel}
                breakers={props.circuitBreakers}
              />
              <DiscoverFunnel
                watchlist={props.pipelineWatchlist}
                onDeck={props.pipelineOnDeck}
                actionable={props.pipelineActionable}
              />
            </div>
          ) : (
            <div className="space-y-4 animate-fade-up">
              <LatestInsight
                lesson={props.latestLesson}
                symbol={props.latestLessonSymbol}
                setupType={props.latestLessonSetupType}
                rMultiple={props.latestLessonR}
                thesisOutcome={props.latestLessonOutcome}
              />
              <LiveFeed />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex-1 flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
        active
          ? "bg-bg-secondary text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
