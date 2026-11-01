"use client";

import { StatusStrip } from "@/components/overview/StatusStrip";
import { OverviewShell } from "@/components/overview/OverviewShell";
import type { OverviewTabId } from "@/components/overview/OverviewShell";
import { PortfolioTab } from "@/components/overview/PortfolioTab";
import { OrdersTab } from "@/components/overview/OrdersTab";
import { RiskTab } from "@/components/overview/RiskTab";
import { BriefingsTab } from "@/components/overview/BriefingsTab";
import { ActivityTab } from "@/components/overview/ActivityTab";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAccount } from "@/lib/hooks/use-account";
import { usePositions } from "@/lib/hooks/use-positions";
import { useRisk } from "@/lib/hooks/use-risk";
import { useAlerts } from "@/lib/hooks/use-alerts";
import { useProposals } from "@/lib/hooks/use-proposals";
import { Zap } from "lucide-react";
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
  } = useAlerts({ limit: 20 });
  const { data: proposalsData } = useProposals({ status: "PENDING" });

  const isLoading =
    accountLoading || posLoading || riskLoading || alertsLoading;
  const hasError = accountError || posError || riskError || alertsError;

  /* ── Derive data ──────────────────────────────────────────── */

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
  const buyingPower = account?.buyingPower ? num(account.buyingPower) : undefined;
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
      <div className="flex flex-col h-full">
        <div className="flex items-center gap-4 px-4 h-11 border-b border-border">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="flex items-center gap-1 px-4 h-11 border-b border-border">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-7 w-20 rounded-lg" />
          ))}
        </div>
        <div className="flex-1 p-4 grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">
          <Skeleton className="h-48 rounded-xl" />
          <div className="space-y-3">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  /* ── Error ──────────────────────────────────────────────── */

  if (hasError) {
    return (
      <div className="flex items-center justify-center h-full">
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
    <div className="flex flex-col h-full overflow-hidden">
      {/* Persistent status strip */}
      <StatusStrip
        equity={equity}
        todayPnl={todayPnl}
        todayPnlPct={todayPnlPct}
        regime={regimeData.current}
        heatCurrent={heatCurrent}
        heatMax={heatMax}
        positionCount={positions.length}
        pendingCount={pendingCount}
      />

      {/* Tab shell + content */}
      <OverviewShell
        badges={{
          portfolio: positions.length > 0 ? positions.length : undefined,
          orders: pendingCount > 0 ? pendingCount : undefined,
          risk: circuitBreakers.filter((b) => b.status === "TRIGGERED").length || undefined,
        }}
      >
        {(activeTab: OverviewTabId) => {
          switch (activeTab) {
            case "portfolio":
              return (
                <PortfolioTab
                  positions={positions}
                  equity={equity}
                  previousClose={previousClose}
                  lastReconciled={account?.lastUpdated ?? ""}
                  todayPnl={todayPnl}
                  todayPnlPct={todayPnlPct}
                  heatCurrent={heatCurrent}
                  heatMax={heatMax}
                  buyingPower={buyingPower}
                />
              );
            case "orders":
              return (
                <OrdersTab
                  pendingCount={pendingCount}
                  unprotectedPositions={0}
                />
              );
            case "risk":
              return (
                <RiskTab
                  circuitBreakers={circuitBreakers}
                  alerts={alerts}
                  regime={regimeData}
                  heatCurrent={heatCurrent}
                  heatMax={heatMax}
                  equity={equity}
                  buyingPower={buyingPower}
                />
              );
            case "briefings":
              return <BriefingsTab />;
            case "activity":
              return <ActivityTab />;
          }
        }}
      </OverviewShell>
    </div>
  );
}
