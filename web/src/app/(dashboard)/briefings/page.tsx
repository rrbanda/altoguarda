"use client";

import { useState, useMemo, useEffect } from "react";
import {
  FileText,
  ChevronLeft,
  ChevronRight,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sun,
  Moon,
  BarChart3,
  TrendingUp,
  CalendarDays,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { useBriefings, type BriefingData } from "@/lib/hooks/use-briefings";
import type { BriefingSection } from "@/lib/services/briefing-service";

/* ── Constants ──────────────────────────────────────────────────── */

const BRIEFING_TYPES = [
  { id: "MORNING", label: "Morning", icon: Sun, schedule: "Daily 8:00 AM ET" },
  { id: "EOD", label: "End of Day", icon: Moon, schedule: "Daily 4:15 PM ET" },
  { id: "WEEKLY", label: "Weekly", icon: CalendarDays, schedule: "Saturday 10 AM ET" },
  { id: "MONTHLY", label: "Monthly", icon: BarChart3, schedule: "1st Saturday" },
  { id: "QUARTERLY", label: "Quarterly", icon: TrendingUp, schedule: "Jan/Apr/Jul/Oct" },
] as const;

/* ── Date helpers ───────────────────────────────────────────────── */

function formatDate(d: Date): string {
  return d.toISOString().split("T")[0];
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function startOfWeek(d: Date): Date {
  const r = new Date(d);
  r.setDate(r.getDate() - r.getDay());
  return r;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function startOfQuarter(d: Date): Date {
  const q = Math.floor(d.getMonth() / 3) * 3;
  return new Date(d.getFullYear(), q, 1);
}

function getDateRange(type: string, anchor: Date): { from: string; to: string; label: string } {
  switch (type) {
    case "MORNING":
    case "EOD":
      return {
        from: formatDate(addDays(anchor, -30)),
        to: formatDate(anchor),
        label: "Last 30 days",
      };
    case "WEEKLY":
      return {
        from: formatDate(addDays(startOfWeek(anchor), -12 * 7)),
        to: formatDate(anchor),
        label: "Last 12 weeks",
      };
    case "MONTHLY":
      return {
        from: formatDate(new Date(anchor.getFullYear(), anchor.getMonth() - 11, 1)),
        to: formatDate(anchor),
        label: "Last 12 months",
      };
    case "QUARTERLY": {
      const qs = startOfQuarter(anchor);
      return {
        from: formatDate(new Date(qs.getFullYear() - 1, qs.getMonth(), 1)),
        to: formatDate(anchor),
        label: "Last 4 quarters",
      };
    }
    default:
      return { from: formatDate(addDays(anchor, -30)), to: formatDate(anchor), label: "" };
  }
}

function formatTargetDate(type: string, dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  const opts: Intl.DateTimeFormatOptions = { timeZone: "America/New_York" };

  switch (type) {
    case "MORNING":
    case "EOD":
      return d.toLocaleDateString("en-US", { ...opts, weekday: "short", month: "short", day: "numeric" });
    case "WEEKLY":
      return `Week of ${d.toLocaleDateString("en-US", { ...opts, month: "short", day: "numeric" })}`;
    case "MONTHLY":
      return d.toLocaleDateString("en-US", { ...opts, month: "long", year: "numeric" });
    case "QUARTERLY": {
      const m = d.getMonth();
      const q = Math.floor(m / 3) + 1;
      return `Q${q} ${d.getFullYear()}`;
    }
    default:
      return dateStr;
  }
}

/* ── Section status badge ───────────────────────────────────────── */

const statusConfig = {
  OK: { icon: CheckCircle2, color: "text-green-500", bg: "bg-green-500/10", label: "OK" },
  WARNING: { icon: AlertTriangle, color: "text-amber-500", bg: "bg-amber-500/10", label: "Warning" },
  CRITICAL: { icon: XCircle, color: "text-red-500", bg: "bg-red-500/10", label: "Critical" },
} as const;

function SectionStatusBadge({ status }: { status?: string }) {
  if (!status || !(status in statusConfig)) return null;
  const cfg = statusConfig[status as keyof typeof statusConfig];
  const Icon = cfg.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", cfg.bg, cfg.color)}>
      <Icon className="h-3 w-3" />
      {cfg.label}
    </span>
  );
}

/* ── Briefing renderer ──────────────────────────────────────────── */

function BriefingView({ briefing }: { briefing: BriefingData }) {
  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-xl font-bold">
            {formatTargetDate(briefing.type, briefing.targetDate)}
          </h2>
          {briefing.summary && (
            <p className="mt-1 text-sm text-muted-foreground">{briefing.summary}</p>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {briefing.regime && (
            <span className={cn(
              "rounded-full px-2 py-0.5 font-medium",
              briefing.regime === "RISK_ON" ? "bg-green-500/10 text-green-500" :
              briefing.regime === "CAUTIOUS" ? "bg-orange-500/10 text-orange-500" :
              briefing.regime === "RISK_OFF" ? "bg-red-500/10 text-red-500" :
              "bg-amber-500/10 text-amber-500"
            )}>
              {briefing.regime.replace(/_/g, " ")}
            </span>
          )}
          <TimeAgo timestamp={briefing.generatedAt} />
        </div>
      </div>

      {/* Sections */}
      {briefing.sections.map((section: BriefingSection, i: number) => (
        <Card key={i} className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">{section.title}</h3>
            <SectionStatusBadge status={section.status} />
          </div>
          <div className="prose prose-sm prose-invert max-w-none text-sm text-secondary-foreground leading-relaxed whitespace-pre-wrap">
            {section.content}
          </div>
        </Card>
      ))}

      {/* Action Items */}
      {briefing.actionItems && briefing.actionItems.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-semibold">Action Items</h3>
          <ul className="space-y-2">
            {briefing.actionItems.map((item: string, i: number) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span className="text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Metadata footer */}
      {briefing.metadata && Object.keys(briefing.metadata).length > 0 && (
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {briefing.metadata.spy_change != null && (
            <span>SPY {Number(briefing.metadata.spy_change) >= 0 ? "+" : ""}{Number(briefing.metadata.spy_change).toFixed(2)}%</span>
          )}
          {briefing.metadata.vix != null && (
            <span>VIX {Number(briefing.metadata.vix).toFixed(1)}</span>
          )}
          {briefing.metadata.breadth_score != null && (
            <span>Breadth {Number(briefing.metadata.breadth_score)}/100</span>
          )}
          {briefing.hermesSessionId && (
            <span className="ml-auto font-mono opacity-50">
              Session: {briefing.hermesSessionId.slice(0, 12)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Date list sidebar ──────────────────────────────────────────── */

function DateList({
  briefings,
  selectedId,
  onSelect,
  type,
}: {
  briefings: BriefingData[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  type: string;
}) {
  if (briefings.length === 0) return null;

  return (
    <div className="space-y-1">
      {briefings.map((b) => {
        const isActive = b.briefingId === selectedId;
        const hasWarning = b.sections.some(
          (s: BriefingSection) => s.status === "WARNING" || s.status === "CRITICAL"
        );

        return (
          <button
            key={b.briefingId}
            onClick={() => onSelect(b.briefingId)}
            className={cn(
              "w-full rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
              isActive
                ? "bg-accent/15 text-accent font-medium"
                : "text-muted-foreground hover:bg-muted/50"
            )}
          >
            <div className="flex items-center justify-between">
              <span>{formatTargetDate(type, b.targetDate)}</span>
              {hasWarning && (
                <AlertTriangle className="h-3 w-3 text-amber-500" />
              )}
            </div>
            {b.summary && (
              <p className="mt-0.5 truncate text-xs opacity-70">
                {b.summary}
              </p>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ── Loading skeleton ───────────────────────────────────────────── */

function BriefingsLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-2 h-4 w-64" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-24 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
        <div className="space-y-4">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/* ── Page ────────────────────────────────────────────────────────── */

export default function BriefingsPage() {
  const [activeType, setActiveType] = useState("MORNING");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dateAnchor, setDateAnchor] = useState<Date | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setDateAnchor(new Date());
    setMounted(true);
  }, []);

  const range = useMemo(
    () => getDateRange(activeType, dateAnchor ?? new Date(2026, 0, 1)),
    [activeType, dateAnchor]
  );

  const { data, error, isLoading } = useBriefings({
    type: activeType,
    from: range.from,
    to: range.to,
  });

  const briefings = data?.briefings ?? [];
  const selected = selectedId
    ? briefings.find((b) => b.briefingId === selectedId) ?? null
    : briefings[0] ?? null;

  // Auto-select first when type changes
  const effectiveSelected = selected;

  const typeConfig = BRIEFING_TYPES.find((t) => t.id === activeType)!;

  function navigateBack() {
    const now = new Date();
    switch (activeType) {
      case "MORNING":
      case "EOD":
        setDateAnchor((d) => addDays(d ?? now, -30));
        break;
      case "WEEKLY":
        setDateAnchor((d) => addDays(d ?? now, -12 * 7));
        break;
      case "MONTHLY":
        setDateAnchor((d) => {
          const prev = d ?? now;
          return new Date(prev.getFullYear(), prev.getMonth() - 12, 1);
        });
        break;
      case "QUARTERLY":
        setDateAnchor((d) => {
          const prev = d ?? now;
          return new Date(prev.getFullYear() - 1, prev.getMonth(), 1);
        });
        break;
    }
    setSelectedId(null);
  }

  function navigateForward() {
    const now = new Date();
    switch (activeType) {
      case "MORNING":
      case "EOD":
        setDateAnchor((d) => {
          const prev = d ?? now;
          const next = addDays(prev, 30);
          return next > now ? now : next;
        });
        break;
      case "WEEKLY":
        setDateAnchor((d) => {
          const prev = d ?? now;
          const next = addDays(prev, 12 * 7);
          return next > now ? now : next;
        });
        break;
      case "MONTHLY":
        setDateAnchor((d) => {
          const prev = d ?? now;
          const next = new Date(prev.getFullYear(), prev.getMonth() + 12, 1);
          return next > now ? now : next;
        });
        break;
      case "QUARTERLY":
        setDateAnchor((d) => {
          const prev = d ?? now;
          const next = new Date(prev.getFullYear() + 1, prev.getMonth(), 1);
          return next > now ? now : next;
        });
        break;
    }
    setSelectedId(null);
  }

  const canGoForward = dateAnchor ? formatDate(dateAnchor) < formatDate(new Date()) : false;

  if (!mounted || isLoading) return <BriefingsLoadingSkeleton />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Briefings</h1>
        <p className="text-sm text-muted-foreground">
          AI-generated market analysis and trading reports
        </p>
      </div>

      {/* Type tabs */}
      <div className="flex flex-wrap gap-2">
        {BRIEFING_TYPES.map((t) => {
          const Icon = t.icon;
          const isActive = activeType === t.id;
          return (
            <button
              key={t.id}
              onClick={() => {
                setActiveType(t.id);
                setSelectedId(null);
                setDateAnchor(new Date()); // safe: only called after mount
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-accent text-accent-foreground"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Date navigation */}
      <div className="flex items-center gap-3">
        <button
          onClick={navigateBack}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Calendar className="h-4 w-4" />
          <span>{range.label}</span>
          <span className="font-mono text-xs opacity-60">
            {range.from} — {range.to}
          </span>
        </div>
        <button
          onClick={navigateForward}
          disabled={!canGoForward}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted transition-colors disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="ml-auto text-xs text-muted-foreground">
          {briefings.length} briefing{briefings.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Error */}
      {error && (
        <EmptyState
          icon={FileText}
          title="Failed to load briefings"
          description={error.message || "An error occurred while fetching briefings."}
        />
      )}

      {/* Content */}
      {!error && briefings.length === 0 ? (
        <EmptyState
          icon={typeConfig.icon}
          title={`No ${typeConfig.label.toLowerCase()} briefings yet`}
          description={`${typeConfig.label} briefings are generated by the Hermes agent on schedule (${typeConfig.schedule}). They will appear here once the first one runs.`}
          actionLabel="Open Agent Chat"
          actionHref="/chat"
        />
      ) : !error && (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          {/* Date sidebar */}
          <div className="lg:max-h-[calc(100vh-280px)] lg:overflow-y-auto lg:pr-2">
            <DateList
              briefings={briefings}
              selectedId={effectiveSelected?.briefingId ?? null}
              onSelect={(id) => setSelectedId(id)}
              type={activeType}
            />
          </div>

          {/* Briefing content */}
          <div>
            {effectiveSelected ? (
              <BriefingView briefing={effectiveSelected} />
            ) : (
              <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
                Select a briefing from the list
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
