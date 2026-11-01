"use client";

import { useState } from "react";
import { EquityCard } from "@/components/overview/EquityCard";
import { PnlCard } from "@/components/overview/PnlCard";
import { RegimeCard } from "@/components/overview/RegimeCard";
import { PositionsPanel } from "@/components/overview/PositionsPanel";
import { PendingPanel } from "@/components/overview/PendingPanel";
import { AlertFeed } from "@/components/overview/AlertFeed";
import { CircuitBreakers } from "@/components/overview/CircuitBreakers";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { useAccount } from "@/lib/hooks/use-account";
import { usePositions } from "@/lib/hooks/use-positions";
import { useRisk } from "@/lib/hooks/use-risk";
import { useAlerts } from "@/lib/hooks/use-alerts";
import { useProposals } from "@/lib/hooks/use-proposals";
import { cn } from "@/lib/utils";
import { Wallet, ShieldCheck, Bell, Zap } from "lucide-react";
import type { RegimeData, CircuitBreaker, Position, MarketRegime, Alert } from "@/types/trading";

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
    breakers: circuitBreakers.filter((b) => b.status === "TRIGGERED").length || undefined,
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
              <Icon className={cn("h-4 w-4", isActive && "text-accent")} />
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
          <PendingPanel pendingApprovals={pendingCount} unprotectedPositions={0} />
        )}
        {activeTab === "alerts" && (
          <AlertFeed alerts={alerts} />
        )}
        {activeTab === "breakers" && (
          <CircuitBreakers breakers={circuitBreakers} />
        )}
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const { data: account, isLoading: accountLoading, error: accountError } = useAccount();
  const { data: posData, isLoading: posLoading, error: posError } = usePositions();
  const { data: riskData, isLoading: riskLoading, error: riskError } = useRisk();
  const { data: alertsData, isLoading: alertsLoading, error: alertsError } = useAlerts({ limit: 5 });
  const { data: proposalsData } = useProposals({ status: "PENDING" });

  const isLoading = accountLoading || posLoading || riskLoading || alertsLoading;
  const hasError = accountError || posError || riskError || alertsError;

  // Map broker positions to the Position type expected by PositionsPanel
  const positions: Position[] = (posData?.positions ?? []).map((p, idx) => ({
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
    rMultiple: num(p.unrealizedPnl) / (num(p.avgEntryPrice) * 0.07 || 1),
    daysHeld: 0,
    timeStopDays: 20,
  }));

  // Compute PnL from positions
  const equity = num(account?.equity);
  const todayPnl = num(account?.dailyPnl) || positions.reduce((sum, p) => sum + p.unrealizedPnl, 0);
  const todayPnlPct = num(account?.dailyPnlPct) || (equity > 0 ? (todayPnl / equity) * 100 : 0);
  const previousClose = equity - todayPnl;

  // Map risk regime to RegimeData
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

  // Map risk circuit breakers to CircuitBreaker[]
  const circuitBreakers: CircuitBreaker[] = (riskData?.circuitBreakers ?? []).map(
    (cb: { name: string; status: string; current: unknown; limit: unknown; message?: string }) => ({
      name: cb.name,
      label: cb.name
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c: string) => c.toUpperCase()),
      currentValue: num(cb.current),
      threshold: num(cb.limit),
      unit: cb.name.includes("pnl") || cb.name.includes("drawdown") || cb.name.includes("heat") ? "%" : "",
      status: (cb.status === "TRIGGERED" ? "TRIGGERED" : cb.status === "WARNING" ? "WARNING" : "OK") as
        | "OK"
        | "WARNING"
        | "TRIGGERED",
    })
  );

  // Alerts
  const alerts = (alertsData?.alerts ?? []) as Alert[];

  // Pending proposals count
  const pendingCount = Array.isArray(proposalsData?.proposals)
    ? proposalsData.proposals.length
    : 0;

  // Heat values from circuit breakers
  const heatBreaker = circuitBreakers.find((b) => b.name.includes("heat"));
  const heatCurrent = heatBreaker?.currentValue ?? 0;
  const heatMax =
    heatBreaker?.threshold ??
    (regimeData.current === "RISK_ON"
      ? 3.0
      : regimeData.current === "MODERATE"
        ? 2.0
        : 1.0);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <CardSkeleton />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (hasError) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <h2 className="mb-2 text-lg font-semibold text-loss">Failed to load dashboard</h2>
          <p className="text-sm text-muted-foreground">
            {accountError?.message || posError?.message || riskError?.message || alertsError?.message || "An unexpected error occurred."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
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
