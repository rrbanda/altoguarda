"use client";

import { useState } from "react";
import { WelcomeBanner } from "@/components/overview/WelcomeBanner";
import { EquityCard } from "@/components/overview/EquityCard";
import { PnlCard } from "@/components/overview/PnlCard";
import { RegimeCard } from "@/components/overview/RegimeCard";
import { PositionsPanel } from "@/components/overview/PositionsPanel";
import { PendingPanel } from "@/components/overview/PendingPanel";
import { AlertFeed } from "@/components/overview/AlertFeed";
import { CircuitBreakers } from "@/components/overview/CircuitBreakers";
import { Card, CardTitle } from "@/components/ui/Card";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { GettingStartedSteps } from "@/components/ui/EmptyState";
import { MarketStatusBar } from "@/components/overview/MarketStatusBar";
import { EquityChart } from "@/components/overview/EquityChart";
import { MarketMoversPanel } from "@/components/overview/MarketMoversPanel";
import { ActivityFeed } from "@/components/overview/ActivityFeed";
import { NewsFeed } from "@/components/overview/NewsFeed";
import { TradeUpdatesPanel } from "@/components/overview/TradeUpdatesPanel";
import { useAccount } from "@/lib/hooks/use-account";
import { usePositions } from "@/lib/hooks/use-positions";
import { useRisk } from "@/lib/hooks/use-risk";
import { useAlerts } from "@/lib/hooks/use-alerts";
import { useProposals } from "@/lib/hooks/use-proposals";
import { useAuth } from "@/providers/AuthProvider";
import { cn } from "@/lib/utils";
import { Wallet, ShieldCheck, Bell, Zap, Sparkles, ChevronRight, BarChart3, Radio } from "lucide-react";
import Link from "next/link";
import type {
  RegimeData,
  CircuitBreaker,
  Position,
  MarketRegime,
  Alert,
} from "@/types/trading";

function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = parseFloat(v);
    return Number.isNaN(n) ? 0 : n;
  }
  return 0;
}

/* ── Tab definitions ──────────────────────────────────────────────── */

const OVERVIEW_TABS = [
  { id: "positions", label: "Positions", icon: Wallet },
  { id: "pending", label: "Pending", icon: ShieldCheck },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "breakers", label: "Circuit Breakers", icon: Zap },
  { id: "market", label: "Market Intel", icon: BarChart3 },
  { id: "live", label: "Live Feed", icon: Radio },
] as const;

type OverviewTabId = (typeof OVERVIEW_TABS)[number]["id"];

function OverviewTabs({
  positions,
  pendingCount,
  alerts,
  circuitBreakers,
}: {
  positions: Position[];
  pendingCount: number;
  alerts: Alert[];
  circuitBreakers: CircuitBreaker[];
}) {
  const [activeTab, setActiveTab] = useState<OverviewTabId>("positions");

  const badges: Record<OverviewTabId, number | undefined> = {
    positions: positions.length > 0 ? positions.length : undefined,
    pending: pendingCount > 0 ? pendingCount : undefined,
    alerts: alerts.length > 0 ? alerts.length : undefined,
    breakers:
      circuitBreakers.filter((b) => b.status === "TRIGGERED").length ||
      undefined,
    market: undefined,
    live: undefined,
  };

  return (
    <div className="space-y-4">
      {/* Tab bar */}
      <div className="flex gap-1 rounded-2xl bg-muted/40 p-1 backdrop-blur-sm border border-border">
        {OVERVIEW_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const badge = badges[tab.id];

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200",
                isActive
                  ? "bg-card text-foreground shadow-[var(--shadow-md)] border border-border"
                  : "text-muted-foreground hover:text-foreground hover:bg-card/50"
              )}
            >
              <Icon
                className={cn("h-4 w-4", isActive && "text-accent")}
              />
              <span className="hidden sm:inline">{tab.label}</span>
              {badge !== undefined && (
                <span
                  className={cn(
                    "inline-flex h-5 min-w-5 items-center justify-center rounded-full text-[10px] font-bold",
                    isActive
                      ? "bg-accent text-accent-foreground"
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
      <div className="animate-fade-up" key={activeTab}>
        {activeTab === "positions" && (
          <PositionsPanel positions={positions} />
        )}
        {activeTab === "pending" && (
          <PendingPanel
            pendingApprovals={pendingCount}
            unprotectedPositions={0}
          />
        )}
        {activeTab === "alerts" && <AlertFeed alerts={alerts} />}
        {activeTab === "breakers" && (
          <CircuitBreakers breakers={circuitBreakers} />
        )}
        {activeTab === "market" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <MarketMoversPanel />
            <NewsFeed />
          </div>
        )}
        {activeTab === "live" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <TradeUpdatesPanel />
            <ActivityFeed />
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Getting Started Card ──────────────────────────────────────── */

function GettingStartedCard({
  hasPositions,
  hasProposals,
  hasBriefings,
}: {
  hasPositions: boolean;
  hasProposals: boolean;
  hasBriefings: boolean;
}) {
  const steps = [
    {
      label: "Read Briefing",
      description: "Check today's market",
      href: "/briefings",
      done: hasBriefings,
    },
    {
      label: "Run Scan",
      description: "Discover setups",
      href: "/discover",
      done: false,
    },
    {
      label: "Add to Watchlist",
      description: "Track candidates",
      href: "/watchlist",
      done: false,
    },
    {
      label: "Review Proposal",
      description: "Evaluate trade plan",
      href: "/proposals",
      done: hasProposals,
    },
    {
      label: "First Trade",
      description: "Approve & execute",
      href: "/approvals",
      done: hasPositions,
    },
  ];

  const currentStep = steps.findIndex((s) => !s.done);

  if (hasPositions) return null;

  return (
    <Card variant="glass" className="overflow-hidden">
      <div className="flex items-center gap-2 px-6 pt-5 pb-3">
        <Sparkles className="h-4 w-4 text-accent" />
        <CardTitle className="text-xs">Your Trading Journey</CardTitle>
        <Link
          href="/chat"
          className="ml-auto text-xs text-accent hover:underline flex items-center gap-1"
        >
          Need help? Ask the agent
          <ChevronRight className="h-3 w-3" />
        </Link>
      </div>
      <GettingStartedSteps
        steps={steps}
        currentStep={currentStep >= 0 ? currentStep : steps.length}
      />
    </Card>
  );
}

/* ── Main Page ──────────────────────────────────────────────────── */

export default function OverviewPage() {
  const {
    data: account,
    isLoading: accountLoading,
    error: accountError,
  } = useAccount();
  const {
    data: posData,
    isLoading: posLoading,
    error: posError,
  } = usePositions();
  const {
    data: riskData,
    isLoading: riskLoading,
    error: riskError,
  } = useRisk();
  const {
    data: alertsData,
    isLoading: alertsLoading,
    error: alertsError,
  } = useAlerts({ limit: 5 });
  const { data: proposalsData } = useProposals({ status: "PENDING" });
  const { user } = useAuth();

  const isLoading =
    accountLoading || posLoading || riskLoading || alertsLoading;
  const hasError = accountError || posError || riskError || alertsError;

  const positions: Position[] = (posData?.positions ?? []).map(
    (p, idx) => ({
      id: idx,
      symbol: p.symbol,
      companyName: p.companyName || p.symbol,
      quantity: num(p.quantity),
      avgEntryPrice: num(p.avgEntryPrice),
      currentPrice: num(p.currentPrice),
      entryDate: "",
      setupType: "VCP" as const,
      regimeAtEntry: "RISK_ON" as const,
      initialRisk: num(p.avgEntryPrice) * 0.07,
      currentStop: num(p.avgEntryPrice) * 0.93,
      stopMethod: "INITIAL" as const,
      targetPrice: num(p.avgEntryPrice) * 1.2,
      status: "OPEN" as const,
      managedBy: "altoguarda" as const,
      broker: "ibkr" as const,
      unrealizedPnl: num(p.unrealizedPnl),
      unrealizedPnlPct: num(p.unrealizedPnlPct),
      rMultiple:
        num(p.unrealizedPnl) / (num(p.avgEntryPrice) * 0.07 || 1),
      daysHeld: 0,
      timeStopDays: 20,
    })
  );

  const equity = num(account?.equity);
  const todayPnl =
    num(account?.dailyPnl) ||
    positions.reduce((sum, p) => sum + p.unrealizedPnl, 0);
  const todayPnlPct =
    num(account?.dailyPnlPct) ||
    (equity > 0 ? (todayPnl / equity) * 100 : 0);
  const previousClose = equity - todayPnl;

  const rawRegime = riskData?.regime;
  const regimeData: RegimeData = {
    current: (rawRegime?.regime as MarketRegime) ?? "MODERATE",
    spyChange: num(rawRegime?.spyChange),
    qqqChange: 0,
    iwmChange: 0,
    vix: num(rawRegime?.vixLevel),
    vixTrend: [],
    breadthAbove200: 0,
    breadthAbove50: 0,
    sectorParticipation: 0,
    totalSectors: 11,
    lastUpdated: rawRegime?.updatedAt ?? "",
  };

  const circuitBreakers: CircuitBreaker[] = (
    riskData?.circuitBreakers ?? []
  ).map(
    (cb: {
      name: string;
      status: string;
      current: unknown;
      limit: unknown;
      message?: string;
    }) => ({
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

  const alerts = (alertsData?.alerts ?? []) as Alert[];

  const pendingCount = Array.isArray(proposalsData?.proposals)
    ? proposalsData.proposals.length
    : 0;

  const heatBreaker = circuitBreakers.find((b) =>
    b.name.includes("heat")
  );
  const heatCurrent = heatBreaker?.currentValue ?? 0;
  const heatMax =
    heatBreaker?.threshold ??
    (regimeData.current === "RISK_ON"
      ? 3.0
      : regimeData.current === "MODERATE"
        ? 2.0
        : 1.0);

  /* ── Loading ──────────────────────────────────────────────── */

  if (isLoading) {
    return (
      <div className="space-y-6">
        {/* Welcome skeleton */}
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-11 rounded-xl" />
          <div>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="mt-1 h-4 w-32" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <CardSkeleton />
      </div>
    );
  }

  /* ── Error ──────────────────────────────────────────────── */

  if (hasError) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-loss/10">
            <Zap className="h-6 w-6 text-loss" />
          </div>
          <h2 className="mb-2 text-lg font-semibold">
            Failed to load dashboard
          </h2>
          <p className="text-sm text-muted-foreground max-w-md">
            {accountError?.message ||
              posError?.message ||
              riskError?.message ||
              alertsError?.message ||
              "An unexpected error occurred. Check your connection and try again."}
          </p>
        </div>
      </div>
    );
  }

  /* ── Render ──────────────────────────────────────────────── */

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Market Status + Welcome Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <div className="flex-1">
          <WelcomeBanner
            userName={user?.name}
            positionCount={positions.length}
            pendingCount={pendingCount}
            unreadAlerts={alerts.length}
          />
        </div>
        <MarketStatusBar />
      </div>

      {/* Getting Started (only shown when no positions yet) */}
      <GettingStartedCard
        hasPositions={positions.length > 0}
        hasProposals={pendingCount > 0}
        hasBriefings={true}
      />

      {/* Portfolio Equity Chart */}
      <EquityChart />

      {/* Key metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 stagger-children">
        <EquityCard
          equity={equity}
          previousClose={previousClose}
          lastReconciled={account?.lastUpdated ?? ""}
        />
        <PnlCard
          todayPnl={todayPnl}
          todayPnlPct={todayPnlPct}
          dailyLossLimitPct={-2.0}
        />
        <RegimeCard
          regime={regimeData}
          heatCurrent={heatCurrent}
          heatMax={heatMax}
        />
      </div>

      {/* Tabbed detail panels */}
      <OverviewTabs
        positions={positions}
        pendingCount={pendingCount}
        alerts={alerts}
        circuitBreakers={circuitBreakers}
      />

    </div>
  );
}
