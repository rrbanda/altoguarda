"use client";

import { useMemo } from "react";
import { StatusStrip } from "@/components/overview/StatusStrip";
import { CommandCenter } from "@/components/overview/CommandCenter";
import type { AttentionItem } from "@/components/overview/AttentionQueue";
import type { GlancePosition } from "@/components/overview/PositionsGlance";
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
import { useAgentStatus } from "@/lib/hooks/use-agent-status";
import { useLatestBriefing } from "@/lib/hooks/use-briefings";
import type { MarketRegime, CircuitBreaker } from "@/types/trading";
import {
  ShieldAlert,
  AlertTriangle,
  Clock,
  FileText,
  Bell,
  User,
} from "lucide-react";
import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import { ProfileSummary } from "@/components/overview/ProfileSummary";
import { StrategyCard } from "@/components/overview/StrategyCard";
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

export default function OverviewPage() {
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

  const spyQuote =
    quotesData?.quotes?.find((q) => q.symbol === "SPY") ?? null;
  const qqqQuote =
    quotesData?.quotes?.find((q) => q.symbol === "QQQ") ?? null;

  /* ── Position merge ──────────────────────────────────── */

  const mergedPositions = useMemo(() => {
    const brokerPos = posData?.positions ?? [];
    const tracked = trackedData?.positions ?? [];

    return brokerPos.map((bp) => {
      const tp = tracked.find((t) => t.symbol === bp.symbol);
      const currentPrice = num(bp.currentPrice);
      const currentStop = tp ? num(tp.currentStop) : 0;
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
            Math.max(num(bp.avgEntryPrice) * 0.07, 1),
        stopDistancePct,
        daysHeld: tp ? daysBetween(tp.entryDate) : 0,
        timeStopDays: tp?.timeStopDays ?? 20,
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
        <div className="flex-1 p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  /* ── Error — no longer blocks render; page degrades gracefully ── */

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

      <div className="px-4 pt-4 lg:px-6 lg:pt-6 space-y-3">
        <ProfileSummary />
        <StrategyCard />
      </div>

      <CommandCenter
        equity={equity}
        todayPnl={todayPnl}
        todayPnlPct={todayPnlPct}
        heatCurrent={heatCurrent}
        heatMax={heatMax}
        winRate={winRate}
        avgR={avgR}
        totalTrades={totalTrades}
        attentionItems={attentionItems}
        positions={glancePositions}
        regime={regime}
        spyQuote={spyQuote}
        qqqQuote={qqqQuote}
        vixLevel={vix}
        circuitBreakers={circuitBreakers}
        pipelineWatchlist={num(pipelineCounts.WATCHLIST)}
        pipelineOnDeck={num(pipelineCounts.ON_DECK)}
        pipelineActionable={num(pipelineCounts.ACTIONABLE)}
        latestLesson={latestRef?.lesson ?? null}
        latestLessonSymbol={latestRef?.symbol ?? null}
        latestLessonSetupType={latestRef?.setupType ?? null}
        latestLessonR={latestRef?.rMultiple ?? null}
        latestLessonOutcome={latestRef?.thesisOutcome ?? null}
        pendingProposals={pendingCount}
      />
    </div>
  );
}

function daysBetween(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}
