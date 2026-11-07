"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { HeroMetrics } from "./HeroMetrics";
import { AttentionQueue, type AttentionItem } from "./AttentionQueue";
import { PositionsGlance, type GlancePosition } from "./PositionsGlance";
import { MarketPulse } from "./MarketPulse";
import { DiscoverFunnel } from "./DiscoverFunnel";
import { LatestInsight } from "./LatestInsight";
import { LiveFeed } from "./LiveFeed";
import { AgentSummary } from "./AgentSummary";
import { cn } from "@/lib/utils";
import type { CircuitBreaker } from "@/types/trading";
import type { BrokerQuote } from "@/lib/broker/types";
import { BarChart3, Rss, Bot } from "lucide-react";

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
  pendingProposals: number;
}

export type { AttentionItem, GlancePosition };

type RightTab = "market" | "feed" | "agent";

export function CommandCenter(props: CommandCenterProps) {
  const [rightTab, setRightTab] = useState<RightTab>("market");
  const router = useRouter();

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

      {/* Quick Agent Bar */}
      <QuickAgentBar router={router} />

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
            <TabButton
              active={rightTab === "agent"}
              onClick={() => setRightTab("agent")}
              icon={Bot}
              label="Agent"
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
          ) : rightTab === "feed" ? (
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
          ) : (
            <AgentSummary
              pipelineWatchlist={props.pipelineWatchlist}
              pipelineOnDeck={props.pipelineOnDeck}
              pipelineActionable={props.pipelineActionable}
              pendingProposals={props.pendingProposals}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function QuickAgentBar({ router }: { router: ReturnType<typeof useRouter> }) {
  const [query, setQuery] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    router.push(`/chat?prompt=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="mx-auto w-full max-w-2xl">
      <form onSubmit={handleSubmit} className="relative">
        <div className="flex items-center gap-2 rounded-full border border-border bg-muted/40 px-4 py-2.5 backdrop-blur-md transition-colors focus-within:border-accent/50">
          <Bot className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask the agent anything..."
            className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-white transition-colors hover:bg-accent/90 disabled:bg-muted-foreground/35"
            disabled={!query.trim()}
            aria-label="Send to agent"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          </button>
        </div>
      </form>
      <div className="mt-2 flex justify-center">
        <button
          type="button"
          onClick={() => router.push(`/chat?prompt=${encodeURIComponent("Based on the current time, my positions, market regime, and pipeline state, what should I focus on right now? Give me a prioritized action list.")}`)}
          className="text-xs font-medium text-accent transition-colors hover:text-accent/80"
        >
          What should I do right now? &rarr;
        </button>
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
