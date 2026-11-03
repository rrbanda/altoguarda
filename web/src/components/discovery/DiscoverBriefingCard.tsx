"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import {
  Bell,
  ArrowRight,
  AlertTriangle,
  Sunrise,
  ShieldAlert,
  Eye,
  X,
  Maximize2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetcher } from "@/lib/api/fetcher";

type BriefingAction =
  | "PROMOTE"
  | "ADVANCE"
  | "SET_ALERT"
  | "REVIEW"
  | "DEMOTE"
  | "REJECT"
  | "WATCH_EARNINGS";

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

export function DiscoverBriefingCard({
  onPromote,
  onSelect,
}: {
  onPromote?: (id: number) => void;
  onSelect?: (id: number) => void;
}) {
  const { data, isLoading } = useSWR<DiscoverBriefingResponse>(
    "/api/discover/briefing",
    fetcher,
    {
      refreshInterval: 0,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      keepPreviousData: true,
      dedupingInterval: 60_000,
    }
  );

  const [open, setOpen] = useState(false);

  const chipCount = useMemo(() => {
    if (!data) return 0;
    return data.topActions.length;
  }, [data]);

  // Lock page scroll while modal is open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (isLoading && !data) {
    return <div className="h-14 rounded-xl border border-accent/20 bg-accent/[0.04]" />;
  }
  if (!data) return null;

  function runAction(a: BriefingItem) {
    if ((a.action === "PROMOTE" || a.action === "ADVANCE") && onPromote) {
      onPromote(a.id);
    } else if (onSelect) {
      onSelect(a.id);
      setOpen(false);
    }
  }

  return (
    <>
      {/* Compact strip — never expands inline */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="group flex w-full items-center gap-3 rounded-xl border border-accent/30 bg-gradient-to-r from-accent/[0.07] via-card/80 to-card/40 px-4 py-3 text-left shadow-[inset_3px_0_0_0_var(--accent)] transition-colors hover:border-accent/50 hover:from-accent/[0.1]"
      >
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
          <Sunrise className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
              Start here
            </span>
            {chipCount > 0 && (
              <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-accent">
                {chipCount} move{chipCount === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <p className="truncate text-sm font-semibold tracking-tight text-foreground">
            {data.headline}
          </p>
          <p className="truncate text-xs text-muted-foreground">{data.summary}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-accent/25 bg-accent/10 px-2.5 py-1.5 text-[11px] font-semibold text-accent group-hover:bg-accent/20">
          <Maximize2 className="h-3 w-3" />
          Open
        </span>
      </button>

      {/* Scrollable popup */}
      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-background/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Discover briefing"
            className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-2xl border border-border bg-card shadow-2xl sm:max-h-[85vh] sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
                    <Sunrise className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
                      Start here
                    </p>
                    <h2 className="text-base font-semibold tracking-tight text-foreground">
                      Discover briefing
                    </h2>
                  </div>
                </div>
                <p className="text-sm font-medium leading-snug text-foreground">
                  {data.headline}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {data.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close briefing"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              {data.agentSummary && (
                <p className="mb-4 rounded-lg border border-border/50 bg-muted/20 px-3 py-2 text-xs leading-relaxed text-foreground/85">
                  <span className="font-semibold text-accent">Agent morning: </span>
                  {data.agentSummary}
                  {data.latestAgentBriefingId && (
                    <>
                      {" "}
                      <Link
                        href="/briefings"
                        className="font-medium text-accent underline-offset-2 hover:underline"
                      >
                        Full briefing
                      </Link>
                    </>
                  )}
                </p>
              )}

              {data.topActions.length > 0 && (
                <div className="mb-5 space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    Next moves
                  </p>
                  <ul className="space-y-2">
                    {data.topActions.map((a) => (
                      <li
                        key={`top-${a.id}-${a.action}`}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-border/50 bg-background/80 px-3 py-2.5"
                      >
                        <span
                          className={cn(
                            "rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                            urgencyClass(a.urgency)
                          )}
                        >
                          {a.urgency}
                        </span>
                        <span className="text-sm font-bold tracking-tight">
                          {a.symbol}
                        </span>
                        <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                          {a.note}
                        </span>
                        <button
                          type="button"
                          onClick={() => runAction(a)}
                          className="inline-flex items-center gap-1 rounded-md bg-accent/10 px-2.5 py-1.5 text-[11px] font-semibold text-accent hover:bg-accent/20"
                        >
                          <ActionIcon action={a.action} />
                          {ACTION_LABEL[a.action]}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2">
                <BriefList title="At / near pivot" items={data.approachingPivot} />
                <BriefList title="Fresh Qualified" items={data.newQualified} />
                <BriefList title="Structure risk" items={data.deteriorating} />
                <BriefList title="Earnings ≤7d" items={data.earningsRisk} />
              </div>
            </div>

            <footer className="shrink-0 border-t border-border/60 px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs font-semibold hover:bg-muted/50 sm:w-auto sm:px-4"
              >
                Back to board
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}

function BriefList({ title, items }: { title: string; items: BriefingItem[] }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        {title}
        {items.length > 0 && (
          <span className="ml-1 tabular-nums text-foreground/70">({items.length})</span>
        )}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground/70">None</p>
      ) : (
        <ul className="space-y-2.5">
          {items.slice(0, 8).map((i) => (
            <li key={`${title}-${i.id}`} className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-sm font-semibold tracking-tight text-foreground">
                  {i.symbol}
                </span>
                <span
                  className={cn(
                    "rounded px-1 py-px text-[9px] font-bold uppercase",
                    urgencyClass(i.urgency)
                  )}
                >
                  {ACTION_LABEL[i.action]}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {i.note}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
