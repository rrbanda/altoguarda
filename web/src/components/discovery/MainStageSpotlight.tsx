"use client";

import useSWR from "swr";
import Link from "next/link";
import {
  ArrowRight, AlertTriangle, Sunrise, ShieldAlert, Eye, Bell,
  Zap, TrendingUp, Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetcher } from "@/lib/api/fetcher";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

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
  PROMOTE: "Promote",
  ADVANCE: "To Actionable",
  SET_ALERT: "Set alert",
  REVIEW: "Review",
  DEMOTE: "Demote",
  REJECT: "Remove",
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

interface Props {
  onPromote?: (id: number) => void;
  onSelect: (id: number) => void;
}

export function MainStageSpotlight({ onPromote, onSelect }: Props) {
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
      {/* Header */}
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
              {rsData?.strategyTagline ?? "Select a candidate from the pipeline rail to view details."}
            </p>
          )}
        </div>
      </div>

      {/* Agent summary */}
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

      {/* Next moves */}
      {briefing && briefing.topActions.length > 0 && (
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Next moves</p>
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

      {/* Suggestions: near pivot */}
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

      {/* Detail grids */}
      {briefing && (
        <div className="grid gap-5 sm:grid-cols-2">
          <BriefList title="At / near pivot" items={briefing.approachingPivot} onSelect={onSelect} />
          <BriefList title="Fresh Qualified" items={briefing.newQualified} onSelect={onSelect} />
          <BriefList title="Structure risk" items={briefing.deteriorating} onSelect={onSelect} />
          <BriefList title="Earnings ≤7d" items={briefing.earningsRisk} onSelect={onSelect} />
        </div>
      )}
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
