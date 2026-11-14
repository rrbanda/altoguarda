"use client";

import { useMemo, useState } from "react";
import { StatusStrip } from "@/components/overview/StatusStrip";
import { EquityChart } from "@/components/overview/EquityChart";
import { RegimeCard } from "@/components/overview/RegimeCard";
import { AgentPulse } from "@/components/overview/AgentPulse";
import { AttentionQueue, type AttentionItem } from "@/components/overview/AttentionQueue";
import { PositionsGlance, type GlancePosition } from "@/components/overview/PositionsGlance";
import { PositionInsights, type InsightPosition } from "@/components/overview/PositionInsights";
import { DiscoverFunnel } from "@/components/overview/DiscoverFunnel";
import { LatestInsight } from "@/components/overview/LatestInsight";
import { LiveFeed } from "@/components/overview/LiveFeed";
import { CircuitBreakers } from "@/components/overview/CircuitBreakers";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAccount } from "@/lib/hooks/use-account";
import { usePositions } from "@/lib/hooks/use-positions";
import { useTrackedPositions } from "@/lib/hooks/use-tracked-positions";
import { useRisk } from "@/lib/hooks/use-risk";
import { useAlerts } from "@/lib/hooks/use-alerts";
import { useProposals } from "@/lib/hooks/use-proposals";
import { usePerformanceStats } from "@/lib/hooks/use-performance";
import { useDiscoverPipeline } from "@/lib/hooks/use-discover-pipeline";
import { useReflections } from "@/lib/hooks/use-reflections";
import { useQuotes } from "@/lib/hooks/use-quotes";
import { useLatestBriefing } from "@/lib/hooks/use-briefings";
import type { MarketRegime, CircuitBreaker } from "@/types/trading";
import { cn } from "@/lib/utils";
import {
  ShieldAlert,
  AlertTriangle,
  Clock,
  FileText,
  Bell,
  User,
  Wallet,
  Shield,
  Search,
  Radio,
  LayoutDashboard,
  BarChart3,
  Newspaper,
} from "lucide-react";
import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import { StrategySetupWizard } from "@/components/setup/StrategySetupWizard";
import { useSetupStatus } from "@/lib/hooks/use-setup-status";

function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = parseFloat(v);
    return Number.isNaN(n) ? 0 : n;
  }
  return 0;
}

type OverviewTab = "all" | "portfolio" | "risk" | "market" | "briefing" | "discover" | "activity";

const TABS: { id: OverviewTab; label: string; icon: React.ElementType }[] = [
  { id: "all", label: "All", icon: LayoutDashboard },
  { id: "portfolio", label: "Portfolio", icon: Wallet },
  { id: "risk", label: "Risk", icon: Shield },
  { id: "market", label: "Market", icon: BarChart3 },
  { id: "briefing", label: "Briefing", icon: Newspaper },
  { id: "discover", label: "Discover", icon: Search },
  { id: "activity", label: "Activity", icon: Radio },
];

export default function OverviewPage() {
  const [activeTab, setActiveTab] = useState<OverviewTab>("all");

  const { isComplete: setupComplete, isLoading: setupLoading } = useSetupStatus();
  const { data: account, isLoading: accountLoading } = useAccount();
  const { data: posData, isLoading: posLoading } = usePositions();
  const { data: trackedData } = useTrackedPositions("OPEN");
  const { data: riskData, isLoading: riskLoading } = useRisk();
  const { data: alertsData, isLoading: alertsLoading } =
    useAlerts({ limit: 20, acknowledged: false });
  const { data: proposalsData } = useProposals({ status: "PENDING" });
  const { data: perfData } = usePerformanceStats();
  const { counts: pipelineCounts } = useDiscoverPipeline();
  const { data: reflectionsData } = useReflections({
    status: "SETTLED",
    limit: 1,
  });
  const { data: quotesData } = useQuotes(["SPY", "QQQ"]);
  const { data: latestBriefing } = useLatestBriefing("morning");
  const { data: profileData } = useSWR<{ warnings: string[] }>(
    "/api/profile",
    fetcher,
    { refreshInterval: 60_000, revalidateOnFocus: false }
  );

  const isLoading =
    accountLoading && !account ||
    posLoading && !posData ||
    riskLoading && !riskData ||
    alertsLoading && !alertsData;

  /* ── Derived values ──────────────────────────────────── */

  const equity = num(account?.equity);
  const todayPnl = num(account?.dailyPnl);
  const todayPnlPct = num(account?.dailyPnlPct);

  const rawRegime = riskData?.regime;
  const regime = (rawRegime?.regime as MarketRegime) ?? "MODERATE";
  const vix = num(rawRegime?.vixLevel);
  const spyChange = num(rawRegime?.spyChange);

  const rawBreakers = riskData?.circuitBreakers ?? [];

  const circuitBreakers: CircuitBreaker[] = rawBreakers.map(
    (cb) => ({
      name: cb.name,
      label: cb.name
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c: string) => c.toUpperCase()),
      currentValue: num(cb.current),
      threshold: num(cb.limit),
      unit:
        cb.name.includes("pnl") ||
        cb.name.includes("drawdown") ||
        cb.name.includes("heat")
          ? "%"
          : "",
      status: (
        cb.status === "TRIGGERED"
          ? "TRIGGERED"
          : cb.status === "WARNING"
            ? "WARNING"
            : "OK"
      ) as "OK" | "WARNING" | "TRIGGERED",
    })
  );

  const heatBreaker = rawBreakers.find((b) => b.name.includes("heat"));
  const heatCurrent = num(heatBreaker?.current);
  const heatMax =
    num(heatBreaker?.limit) ||
    (regime === "RISK_ON" ? 3.0 : regime === "MODERATE" ? 2.0 : 1.0);

  const pendingProposals = (proposalsData?.proposals ?? []) as Array<
    Record<string, unknown>
  >;

  const alerts = (alertsData?.alerts ?? []) as Array<{
    id: number;
    severity: string;
    title: string;
    message: string;
    actionHref?: string;
    acknowledged: boolean;
  }>;
  const unacknowledgedAlerts = alerts.filter((a) => !a.acknowledged);

  const perfStats = perfData as
    | {
        totalTrades: number;
        winRate: number;
        avgRMultiple: number;
      }
    | undefined;

  const winRate = perfStats?.totalTrades ? perfStats.winRate * 100 : null;
  const avgR = perfStats?.totalTrades ? perfStats.avgRMultiple : null;
  const totalTrades = perfStats?.totalTrades ?? null;

  const qqqQuote =
    quotesData?.quotes?.find((q) => q.symbol === "QQQ") ?? null;
  const qqqChange = qqqQuote ? num(qqqQuote.changePct) : undefined;

  /* ── Position merge ──────────────────────────────────── */

  const mergedPositions = useMemo(() => {
    const brokerPos = posData?.positions ?? [];
    const tracked = trackedData?.positions ?? [];

    return brokerPos.map((bp) => {
      const tp = tracked.find((t) => t.symbol === bp.symbol);
      const currentPrice = num(bp.currentPrice);
      const avgEntryPrice = num(bp.avgEntryPrice);
      const currentStop = tp ? num(tp.currentStop) : 0;
      const targetPrice = tp?.targetPrice ? num(tp.targetPrice) : 0;
      const stopDistancePct =
        currentStop > 0 && currentPrice > 0
          ? ((currentPrice - currentStop) / currentPrice) * 100
          : null;

      return {
        symbol: bp.symbol,
        setupType: tp?.setupType ?? "SEPA",
        unrealizedPnl: num(bp.unrealizedPnl),
        unrealizedPnlPct: num(bp.unrealizedPnlPct),
        rMultiple: tp
          ? num(tp.rMultiple)
          : num(bp.unrealizedPnl) /
            Math.max(avgEntryPrice * 0.07, 1),
        stopDistancePct,
        daysHeld: tp ? daysBetween(tp.entryDate) : 0,
        timeStopDays: tp?.timeStopDays ?? 20,
        currentPrice,
        avgEntryPrice,
        currentStop,
        targetPrice,
        stopMethod: tp?.stopMethod ?? "INITIAL",
      };
    });
  }, [posData, trackedData]);

  /* ── Glance positions for table ──────────────────────── */

  const glancePositions: GlancePosition[] = useMemo(
    () =>
      mergedPositions.map((p) => ({
        symbol: p.symbol,
        setupType: p.setupType,
        unrealizedPnl: p.unrealizedPnl,
        unrealizedPnlPct: p.unrealizedPnlPct,
        rMultiple: p.rMultiple,
        stopDistancePct: p.stopDistancePct,
        daysHeld: p.daysHeld,
        timeStopDays: p.timeStopDays,
      })),
    [mergedPositions]
  );

  /* ── Insight positions for AI insights ───────────────── */

  const insightPositions: InsightPosition[] = useMemo(
    () =>
      mergedPositions.map((p) => ({
        symbol: p.symbol,
        currentPrice: p.currentPrice,
        currentStop: p.currentStop,
        avgEntryPrice: p.avgEntryPrice,
        targetPrice: p.targetPrice,
        rMultiple: p.rMultiple,
        stopMethod: p.stopMethod,
        daysHeld: p.daysHeld,
        timeStopDays: p.timeStopDays,
      })),
    [mergedPositions]
  );

  /* ── Attention queue ─────────────────────────────────── */

  const attentionItems: AttentionItem[] = useMemo(() => {
    const items: AttentionItem[] = [];

    for (const cb of rawBreakers) {
      if (cb.status === "TRIGGERED") {
        items.push({
          id: `cb-${cb.name}`,
          severity: "critical",
          type: "circuit_breaker",
          icon: ShieldAlert,
          title: cb.name
            .replace(/_/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase()),
          subtitle: `Limit reached: ${num(cb.current)} / ${num(cb.limit)}`,
          actionHref: "/risk",
        });
      }
    }

    for (const pos of mergedPositions) {
      if (pos.stopDistancePct == null) {
        items.push({
          id: `nostop-${pos.symbol}`,
          severity: "critical",
          type: "missing_stop",
          icon: ShieldAlert,
          title: `No stop-loss: ${pos.symbol}`,
          subtitle: "Priority-1 risk — set a stop immediately",
          actionHref: "/positions",
        });
      } else if (pos.stopDistancePct < 2) {
        items.push({
          id: `stop-${pos.symbol}`,
          severity: "critical",
          type: "near_stop",
          icon: AlertTriangle,
          title: `${pos.symbol} stop ${pos.stopDistancePct.toFixed(1)}% away`,
          subtitle: "Prepare for potential exit",
          actionHref: "/positions",
        });
      } else if (pos.stopDistancePct < 5) {
        items.push({
          id: `stop-${pos.symbol}`,
          severity: "warning",
          type: "approaching_stop",
          icon: AlertTriangle,
          title: `${pos.symbol} approaching stop`,
          subtitle: `${pos.stopDistancePct.toFixed(1)}% from stop`,
          actionHref: "/positions",
        });
      }

      if (
        pos.timeStopDays != null &&
        pos.timeStopDays > 0 &&
        pos.daysHeld != null &&
        pos.daysHeld >= pos.timeStopDays
      ) {
        items.push({
          id: `ts-${pos.symbol}`,
          severity: "warning",
          type: "time_stop",
          icon: Clock,
          title: `${pos.symbol} time stop expired`,
          subtitle: `Day ${pos.daysHeld} of ${pos.timeStopDays}`,
          actionHref: "/positions",
        });
      } else if (
        pos.timeStopDays != null &&
        pos.timeStopDays > 0 &&
        pos.daysHeld != null &&
        pos.timeStopDays - pos.daysHeld <= 3 &&
        pos.timeStopDays - pos.daysHeld > 0
      ) {
        items.push({
          id: `ts-${pos.symbol}`,
          severity: "warning",
          type: "time_stop",
          icon: Clock,
          title: `${pos.symbol} time stop in ${pos.timeStopDays - pos.daysHeld}d`,
          subtitle: `Day ${pos.daysHeld} of ${pos.timeStopDays}`,
          actionHref: "/positions",
        });
      }
    }

    for (const p of pendingProposals) {
      items.push({
        id: `prop-${p.proposalId ?? p.id}`,
        severity: "warning",
        type: "proposal",
        icon: FileText,
        title: `Proposal: ${p.symbol} ${p.side ?? "BUY"}`,
        subtitle:
          ((p.rationale as string)?.slice(0, 80) ||
            `${p.setupType} setup`) ??
          "",
        actionHref: "/proposals?tab=pending",
      });
    }

    for (const a of unacknowledgedAlerts) {
      items.push({
        id: `alert-${a.id}`,
        severity:
          a.severity === "CRITICAL"
            ? "critical"
            : a.severity === "WARNING"
              ? "warning"
              : "info",
        type: "alert",
        icon: Bell,
        title: a.title,
        subtitle: a.message?.slice(0, 80) ?? "",
        actionHref: a.actionHref || "/alerts",
      });
    }

    const profileWarnings = profileData?.warnings ?? [];
    for (const w of profileWarnings) {
      items.push({
        id: `profile-${w.slice(0, 20)}`,
        severity: "info",
        type: "profile_warning",
        icon: User,
        title: w,
        subtitle: "From your trader profile thresholds",
        actionHref: "/settings",
      });
    }

    const order = { critical: 0, warning: 1, info: 2 } as const;
    items.sort((a, b) => order[a.severity] - order[b.severity]);

    return items.slice(0, 8);
  }, [rawBreakers, mergedPositions, pendingProposals, unacknowledgedAlerts, profileData]);

  /* ── Latest reflection ───────────────────────────────── */

  const latestRef = reflectionsData?.reflections?.[0];

  /* ── Agent briefing ──────────────────────────────────── */

  const lastBriefingSummary = latestBriefing?.briefing?.summary ?? null;
  const lastBriefingTime = latestBriefing?.briefing?.createdAt ?? null;

  /* ── Tab badges ──────────────────────────────────────── */

  const tabBadge = (id: OverviewTab): number | undefined => {
    if (id === "portfolio") return mergedPositions.length || undefined;
    if (id === "risk") {
      const count = attentionItems.filter(
        (i) => i.severity === "critical" || i.severity === "warning"
      ).length;
      return count || undefined;
    }
    if (id === "discover") {
      const total = num(pipelineCounts.WATCHLIST) + num(pipelineCounts.ON_DECK) + num(pipelineCounts.ACTIONABLE);
      return total || undefined;
    }
    return undefined;
  };

  /* ── Setup gate — show wizard for unconfigured users ── */

  if (!setupLoading && !setupComplete) {
    return <StrategySetupWizard />;
  }

  /* ── Loading ─────────────────────────────────────────── */

  if (isLoading) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center gap-4 px-4 h-11 border-b border-border">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="flex-1 p-4 lg:p-6 space-y-6">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-10 w-[480px] rounded-lg" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  /* ── Render ──────────────────────────────────────────── */

  const pendingCount = pendingProposals.length;

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="sticky top-0 z-10">
        <StatusStrip
          equity={equity}
          todayPnl={todayPnl}
          todayPnlPct={todayPnlPct}
          regime={regime}
          heatCurrent={heatCurrent}
          heatMax={heatMax}
          positionCount={mergedPositions.length}
          pendingCount={pendingCount}
        />
      </div>

      <div className="flex flex-col gap-6 p-4 lg:p-6">
        {/* Hero: Equity Curve — full width */}
        <div className="min-h-[260px] animate-fade-up">
          <EquityChart
            winRate={winRate}
            avgR={avgR}
            totalTrades={totalTrades}
          />
        </div>

        {/* Tab bar */}
        <div className="flex items-center gap-1 rounded-xl bg-muted/40 p-1 w-fit">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const badge = tabBadge(tab.id);
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all",
                  activeTab === tab.id
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{tab.label}</span>
                {badge != null && (
                  <span
                    className={cn(
                      "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums",
                      activeTab === tab.id
                        ? "bg-accent/10 text-accent"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab content */}
        <div key={activeTab} className="animate-fade-up space-y-6">
          {/* ── All tab ── */}
          {activeTab === "all" && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <RegimeCard
                  regime={regime}
                  vix={vix}
                  spyChange={spyChange}
                  qqqChange={qqqChange}
                  heatCurrent={heatCurrent}
                  heatMax={heatMax}
                />
                <AgentPulse
                  lastBriefingSummary={lastBriefingSummary}
                  lastBriefingTime={lastBriefingTime}
                />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">
                <PositionsGlance positions={glancePositions} />
                <AttentionQueue items={attentionItems} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <DiscoverFunnel
                  watchlist={num(pipelineCounts.WATCHLIST)}
                  onDeck={num(pipelineCounts.ON_DECK)}
                  actionable={num(pipelineCounts.ACTIONABLE)}
                />
                <LatestInsight
                  lesson={latestRef?.lesson ?? null}
                  symbol={latestRef?.symbol ?? null}
                  setupType={latestRef?.setupType ?? null}
                  rMultiple={latestRef?.rMultiple ?? null}
                  thesisOutcome={latestRef?.thesisOutcome ?? null}
                />
                <LiveFeed />
              </div>
            </>
          )}

          {/* ── Portfolio tab ── */}
          {activeTab === "portfolio" && (
            <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">
              <PositionsGlance positions={glancePositions} />
              <PositionInsights
                positions={insightPositions}
                heatCurrent={heatCurrent}
                heatMax={heatMax}
              />
            </div>
          )}

          {/* ── Risk tab ── */}
          {activeTab === "risk" && (
            <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">
              <AttentionQueue items={attentionItems} />
              <CircuitBreakers breakers={circuitBreakers} />
            </div>
          )}

          {/* ── Market tab ── */}
          {activeTab === "market" && (
            <div className="max-w-xl">
              <RegimeCard
                regime={regime}
                vix={vix}
                spyChange={spyChange}
                qqqChange={qqqChange}
                heatCurrent={heatCurrent}
                heatMax={heatMax}
              />
            </div>
          )}

          {/* ── Briefing tab ── */}
          {activeTab === "briefing" && (
            <div className="max-w-xl">
              <AgentPulse
                lastBriefingSummary={lastBriefingSummary}
                lastBriefingTime={lastBriefingTime}
              />
            </div>
          )}

          {/* ── Discover tab ── */}
          {activeTab === "discover" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <DiscoverFunnel
                watchlist={num(pipelineCounts.WATCHLIST)}
                onDeck={num(pipelineCounts.ON_DECK)}
                actionable={num(pipelineCounts.ACTIONABLE)}
              />
              <LatestInsight
                lesson={latestRef?.lesson ?? null}
                symbol={latestRef?.symbol ?? null}
                setupType={latestRef?.setupType ?? null}
                rMultiple={latestRef?.rMultiple ?? null}
                thesisOutcome={latestRef?.thesisOutcome ?? null}
              />
            </div>
          )}

          {/* ── Activity tab ── */}
          {activeTab === "activity" && (
            <div className="max-w-2xl">
              <LiveFeed />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function daysBetween(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}
