"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import {
  ArrowRight, AlertTriangle, Radar, Sunrise, ShieldAlert, Eye, Bell,
  Zap, TrendingUp, Shield,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { fetcher } from "@/lib/api/fetcher";
import { Sparkline } from "@/components/ui/Sparkline";
import { useQuote } from "@/lib/hooks/use-quotes";
import { useChartData } from "@/lib/hooks/use-chart-data";
import { distanceToPivotPct, resolveDisplayPrice } from "@/lib/chart/sync";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";
import type { AutomationLevel } from "@/types/trading";
import { ChartTab } from "./ChartTab";
import { TradePlanTab } from "./TradePlanTab";
import { AnalysisTab } from "./AnalysisTab";
import { CandidateActions } from "./CandidateActions";
import { TrackRecordCard } from "./TrackRecordCard";

/* ── Stage display ──────────────────────────────── */

const STAGE_DISPLAY: Record<string, string> = {
  ACTIONABLE: "Triggered",
  ON_DECK: "Setup",
  WATCHLIST: "Watchlist",
  EXECUTED: "Active",
  REJECTED: "Passed",
};

/* ── Spotlight types ────────────────────────────── */

const STRATEGY_ICONS: Record<string, typeof Zap> = { Zap, TrendingUp, Shield };

type BriefingAction = "PROMOTE" | "ADVANCE" | "SET_ALERT" | "REVIEW" | "DEMOTE" | "REJECT" | "WATCH_EARNINGS";
type BriefingUrgency = "NOW" | "TODAY" | "WATCH";

interface BriefingItem {
  id: number;
  symbol: string;
  note: string;
  stage: string;
  distanceToPivotPct?: number | null;
  earningsDays?: number | null;
  action: BriefingAction;
  urgency: BriefingUrgency;
  priority: number;
}

interface DiscoverBriefingResponse {
  generatedAt: string;
  headline: string;
  summary: string;
  agentSummary: string | null;
  latestAgentBriefingId: string | null;
  counts: Record<string, number>;
  topActions: BriefingItem[];
  newQualified: BriefingItem[];
  approachingPivot: BriefingItem[];
  deteriorating: BriefingItem[];
  earningsRisk: BriefingItem[];
}

interface Suggestion {
  id: number;
  symbol: string;
  message: string;
  distanceToPivotPct: number;
}

const ACTION_LABEL: Record<BriefingAction, string> = {
  PROMOTE: "Move to Setup",
  ADVANCE: "Move to Triggered",
  SET_ALERT: "Set alert",
  REVIEW: "Review",
  DEMOTE: "Move back",
  REJECT: "Pass",
  WATCH_EARNINGS: "Earnings",
};

function ActionIcon({ action }: { action: BriefingAction }) {
  const cls = "h-3.5 w-3.5";
  switch (action) {
    case "PROMOTE":
    case "ADVANCE":
      return <ArrowRight className={cls} />;
    case "SET_ALERT":
      return <Bell className={cls} />;
    case "REJECT":
    case "DEMOTE":
      return <ShieldAlert className={cls} />;
    case "WATCH_EARNINGS":
      return <AlertTriangle className={cls} />;
    default:
      return <Eye className={cls} />;
  }
}

function urgencyClass(u: BriefingUrgency): string {
  if (u === "NOW") return "bg-profit/15 text-profit border-profit/25";
  if (u === "TODAY") return "bg-accent/15 text-accent border-accent/25";
  return "bg-muted/40 text-muted-foreground border-border/60";
}

/* ── Detail tab types ───────────────────────────── */

type DetailTab = "chart" | "plan" | "analysis";

const DETAIL_TABS: { key: DetailTab; label: string }[] = [
  { key: "chart", label: "Chart" },
  { key: "plan", label: "Trade Plan" },
  { key: "analysis", label: "Analysis" },
];

function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-foreground";
  if (score >= 50) return "text-regime-moderate";
  return "text-muted-foreground";
}

function daysAgo(dateStr: string): string {
  const d = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  if (d === 0) return "today";
  if (d === 1) return "1d ago";
  return `${d}d ago`;
}

/* ── Props ──────────────────────────────────────── */

interface Props {
  candidate: DiscoverCandidate | null;
  onPromote?: (id?: number) => void;
  onDemote?: () => void;
  onReject?: () => void;
  onMutate?: () => void;
  onSelect: (id: number) => void;
  automationLevel?: AutomationLevel;
}

/* ── Component ──────────────────────────────────── */

export function CandidateDetail({
  candidate,
  onPromote,
  onDemote,
  onReject,
  onMutate,
  onSelect,
  automationLevel,
}: Props) {
  const isMech = automationLevel === "mechanical" || automationLevel === "autonomous";

  if (!candidate) {
    return (
      <div className="discover-desk__stage">
        {isMech ? (
          <MechanicalEmptyState />
        ) : (
          <SpotlightSection onPromote={onPromote} onSelect={onSelect} />
        )}
      </div>
    );
  }

  return (
    <div className="discover-desk__stage">
      <CandidateDetailView
        candidate={candidate}
        onPromote={onPromote ? () => onPromote() : undefined}
        onDemote={onDemote}
        onReject={onReject}
        onMutate={onMutate}
        automationLevel={automationLevel}
      />
    </div>
  );
}

/* ── Detail view (selected candidate) ───────────── */

function CandidateDetailView({
  candidate: c,
  onPromote,
  onDemote,
  onReject,
  onMutate,
  automationLevel,
}: {
  candidate: DiscoverCandidate;
  onPromote?: () => void;
  onDemote?: () => void;
  onReject?: () => void;
  onMutate?: () => void;
  automationLevel?: AutomationLevel;
}) {
  const [tab, setTab] = useState<DetailTab>("chart");
  const { data: rs } = useRegimeStrategy();
  const { candles } = useChartData(c.symbol, 252);
  const { data: quote } = useQuote(c.symbol);

  const scanPrice = c.currentPrice ? parseFloat(c.currentPrice) : null;
  const lastClose = candles.length > 0 ? candles[candles.length - 1].close : null;
  const { price } = useMemo(
    () => resolveDisplayPrice({ quoteLast: quote?.last, lastClose, scanPrice }),
    [quote?.last, lastClose, scanPrice]
  );
  const pivot = c.pivotPrice ? parseFloat(c.pivotPrice) : null;
  const distPct = useMemo(() => distanceToPivotPct(price, pivot), [price, pivot]);

  let scoreHistory: number[] = [];
  if (c.scoreHistory) {
    try {
      scoreHistory = (JSON.parse(c.scoreHistory) as Array<{ score: number }>).map(
        (h) => h.score
      );
    } catch { /* ignore */ }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-border/60 px-5 py-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold tracking-tight">{c.symbol}</h2>
              {c.setupType && (
                <span className="rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                  {c.setupType}
                </span>
              )}
              {rs?.preferredSetupTypes && c.setupType && c.setupType !== "NONE" && c.setupType !== "SEPA" && (
                rs.preferredSetupTypes.includes(c.setupType) ? (
                  <span className="rounded-md bg-profit/10 px-1.5 py-0.5 text-[9px] font-semibold text-profit">
                    On-strategy
                  </span>
                ) : (
                  <span className="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-500">
                    Off-strategy
                  </span>
                )
              )}
              <span className={cn(
                "rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                c.stage === "ACTIONABLE" ? "bg-profit/10 text-profit" :
                c.stage === "ON_DECK" ? "bg-accent/10 text-accent" :
                "bg-muted text-muted-foreground"
              )}>
                {STAGE_DISPLAY[c.stage] ?? c.stage}
              </span>
            </div>
            {c.companyName && (
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{c.companyName}</p>
            )}
          </div>

          <div className="flex items-center gap-4 text-right">
            {price != null && (
              <div>
                <p className="text-lg font-bold tabular-nums">{formatCurrency(price)}</p>
                {distPct != null && (
                  <p className={cn(
                    "text-[11px] tabular-nums",
                    distPct <= 0 ? "text-profit" : distPct <= 5 ? "text-foreground" : "text-muted-foreground"
                  )}>
                    {distPct > 0 ? "+" : ""}{distPct.toFixed(1)}% from pivot
                  </p>
                )}
              </div>
            )}
            <div className="text-center">
              <p className={cn("text-lg font-bold tabular-nums", scoreColor(c.score))}>
                {c.score}
              </p>
              {scoreHistory.length > 2 && (
                <Sparkline data={scoreHistory} height={16} color="accent" />
              )}
            </div>
          </div>
        </div>

        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
          {c.relativeStrength != null && <span>RS <span className="font-semibold text-foreground">{c.relativeStrength}</span></span>}
          {c.sepaPassCount != null && <span>SEPA <span className="font-semibold text-foreground">{c.sepaPassCount}/8</span></span>}
          {c.earningsDays != null && (
            <span>Earnings in <span className={cn("font-semibold", c.earningsDays <= 5 ? "text-regime-cautious" : "text-foreground")}>{c.earningsDays}d</span></span>
          )}
          {c.addedAt && <span>Added {daysAgo(c.addedAt)}</span>}
        </div>
      </div>

      {/* Tabs */}
      <div className="discover-tabs">
        {DETAIL_TABS.map((t) => (
          <button key={t.key} type="button"
            className={cn("discover-tab", tab === t.key && "discover-tab--active")}
            onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "chart" && <ChartTab candidate={c} />}
        {tab === "plan" && <TradePlanTab candidate={c} onMutate={onMutate} />}
        {tab === "analysis" && <AnalysisTab candidate={c} />}
      </div>

      {/* Action bar */}
      <CandidateActions
        candidate={c}
        onPromote={onPromote}
        onDemote={onDemote}
        onReject={onReject}
        onMutate={onMutate}
        automationLevel={automationLevel ?? rs?.automationLevel}
      />
    </div>
  );
}

/* ── Mechanical empty state ────────────────────── */

function MechanicalEmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="rounded-xl bg-accent/10 p-3">
        <Radar className="h-6 w-6 text-accent" />
      </div>
      <div>
        <p className="text-sm font-semibold">Select a candidate to view details</p>
        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
          Click &ldquo;Scan&rdquo; to screen stocks matching your strategy,
          then select one from the list to see charts, analysis, and trade plans.
        </p>
      </div>
    </div>
  );
}

/* ── Spotlight (no selection) ───────────────────── */

function SpotlightSection({ onPromote, onSelect }: { onPromote?: (id?: number) => void; onSelect: (id: number) => void }) {
  const { data: rsData } = useRegimeStrategy();
  const { data: briefing, isLoading: briefingLoading } = useSWR<DiscoverBriefingResponse>(
    "/api/discover/briefing", fetcher,
    { refreshInterval: 0, revalidateOnFocus: false, dedupingInterval: 60_000 }
  );
  const { data: suggestionsData } = useSWR<{ suggestions: Suggestion[] }>(
    "/api/discover/suggestions", fetcher,
    { refreshInterval: 0, revalidateOnFocus: false, dedupingInterval: 60_000 }
  );

  const suggestions = suggestionsData?.suggestions?.slice(0, 6) ?? [];

  function runAction(a: BriefingItem) {
    if ((a.action === "PROMOTE" || a.action === "ADVANCE") && onPromote) {
      onPromote(a.id);
    } else {
      onSelect(a.id);
    }
  }

  return (
    <div className="space-y-6 p-5">
      <div className="flex items-center gap-3">
        {(() => {
          const StratIcon = STRATEGY_ICONS[rsData?.strategyIcon ?? ""] ?? Sunrise;
          return (
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <StratIcon className="h-5 w-5" />
            </span>
          );
        })()}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
            {rsData?.strategyName ? `${rsData.strategyName}` : "Start here"}
          </p>
          {briefing ? (
            <>
              <p className="text-sm font-semibold tracking-tight">{briefing.headline}</p>
              <p className="text-xs text-muted-foreground">{briefing.summary}</p>
            </>
          ) : briefingLoading ? (
            <div className="mt-1 h-4 w-48 animate-shimmer rounded bg-muted/30" />
          ) : (
            <p className="text-sm text-muted-foreground">
              {rsData?.strategyTagline ?? "Select a candidate from the list to view details."}
            </p>
          )}
        </div>
      </div>

      {briefing?.agentSummary && (
        <p className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs leading-relaxed text-foreground/85">
          <span className="font-semibold text-accent">Agent morning: </span>
          {briefing.agentSummary}
          {briefing.latestAgentBriefingId && (
            <>
              {" "}
              <Link href="/briefings" className="font-medium text-accent underline-offset-2 hover:underline">
                Full briefing
              </Link>
            </>
          )}
        </p>
      )}

      {briefing && briefing.topActions.length > 0 && (
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Action Items</p>
          <ul className="space-y-2">
            {briefing.topActions.map((a) => (
              <li key={`top-${a.id}-${a.action}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border/50 bg-background/80 px-3 py-2.5">
                <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", urgencyClass(a.urgency))}>
                  {a.urgency}
                </span>
                <span className="text-sm font-bold tracking-tight">{a.symbol}</span>
                <span className="min-w-0 flex-1 text-xs text-muted-foreground">{a.note}</span>
                <button type="button" onClick={() => runAction(a)}
                  className="inline-flex items-center gap-1 rounded-md bg-accent/10 px-2.5 py-1.5 text-[11px] font-semibold text-accent hover:bg-accent/20">
                  <ActionIcon action={a.action} /> {ACTION_LABEL[a.action]}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="rounded-xl border border-accent/25 bg-accent/[0.04] p-4">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-accent">
            Setup forming (near pivot)
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button key={s.id} type="button"
                onClick={() => onPromote?.(s.id)}
                className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-background/80 px-2 py-1 text-[11px] font-medium hover:bg-accent/10"
                title={s.message}>
                {s.symbol}
                <span className="tabular-nums text-muted-foreground">{s.distanceToPivotPct.toFixed(1)}%</span>
                <ArrowRight className="h-3 w-3 text-accent" />
              </button>
            ))}
          </div>
        </div>
      )}

      {briefing && (
        <div className="grid gap-5 sm:grid-cols-2">
          <BriefList title="At / near pivot" items={briefing.approachingPivot} onSelect={onSelect} />
          <BriefList title="New on Watchlist" items={briefing.newQualified} onSelect={onSelect} />
          <BriefList title="Structure risk" items={briefing.deteriorating} onSelect={onSelect} />
          <BriefList title="Earnings ≤7d" items={briefing.earningsRisk} onSelect={onSelect} />
        </div>
      )}

      <TrackRecordCard />
    </div>
  );
}

function BriefList({ title, items, onSelect }: { title: string; items: BriefingItem[]; onSelect: (id: number) => void }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        {title}
        {items.length > 0 && <span className="ml-1 tabular-nums text-foreground/70">({items.length})</span>}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground/70">None</p>
      ) : (
        <ul className="space-y-2.5">
          {items.slice(0, 8).map((i) => (
            <li key={`${title}-${i.id}`} className="min-w-0 cursor-pointer rounded-lg px-2 py-1.5 hover:bg-muted/30"
              onClick={() => onSelect(i.id)}>
              <div className="flex items-baseline gap-1.5">
                <span className="text-sm font-semibold tracking-tight">{i.symbol}</span>
                <span className={cn("rounded px-1 py-px text-[9px] font-bold uppercase", urgencyClass(i.urgency))}>
                  {ACTION_LABEL[i.action]}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{i.note}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
