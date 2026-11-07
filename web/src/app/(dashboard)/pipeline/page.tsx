"use client";

import "./pipeline-desk.css";
import { useState } from "react";
import {
  Activity,
  Search,
  Microscope,
  FileText,
  ClipboardList,
  RefreshCw,
  Timer,
  Workflow,
  Bot,
  Zap,
  MessageSquare,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { EmptyState } from "@/components/ui/EmptyState";
import Link from "next/link";
import {
  usePipelineActivity,
  useHermesStatus,
  type ActivityEvent,
  type HermesSession,
} from "@/lib/hooks/use-pipeline";
import { useHealthServices } from "@/lib/hooks/use-health";

type EventFilter = "all" | "scan" | "analysis" | "proposal" | "order" | "reconciliation";

const EVENT_CONFIG: Record<
  ActivityEvent["type"],
  { icon: typeof Activity; label: string; color: string; bgClass: string }
> = {
  scan: { icon: Search, label: "SCAN", color: "text-blue-500", bgClass: "bg-blue-500/10" },
  analysis: { icon: Microscope, label: "ANALYSIS", color: "text-purple-500", bgClass: "bg-purple-500/10" },
  proposal: { icon: FileText, label: "PROPOSAL", color: "text-amber-500", bgClass: "bg-amber-500/10" },
  order: { icon: ClipboardList, label: "ORDER", color: "text-emerald-500", bgClass: "bg-emerald-500/10" },
  reconciliation: { icon: RefreshCw, label: "RECON", color: "text-cyan-500", bgClass: "bg-cyan-500/10" },
};

const STATUS_STYLE: Record<string, { color: string; bg: string }> = {
  COMPLETED: { color: "text-green-400", bg: "bg-green-500/15" },
  RUNNING: { color: "text-amber-400", bg: "bg-amber-500/15" },
  FAILED: { color: "text-red-400", bg: "bg-red-500/15" },
  CANCELLED: { color: "text-muted-foreground", bg: "bg-muted/50" },
  NO_TRADE: { color: "text-muted-foreground", bg: "bg-muted/50" },
  PENDING: { color: "text-amber-400", bg: "bg-amber-500/15" },
  APPROVED: { color: "text-blue-400", bg: "bg-blue-500/15" },
  REJECTED: { color: "text-red-400", bg: "bg-red-500/15" },
  EXPIRED: { color: "text-muted-foreground", bg: "bg-muted/50" },
  EXECUTED: { color: "text-green-400", bg: "bg-green-500/15" },
  BLOCKED: { color: "text-red-400", bg: "bg-red-500/15" },
  INVALIDATED: { color: "text-muted-foreground", bg: "bg-muted/50" },
  MATCHED: { color: "text-green-400", bg: "bg-green-500/15" },
  MISMATCH: { color: "text-red-400", bg: "bg-red-500/15" },
  filled: { color: "text-green-400", bg: "bg-green-500/15" },
  new: { color: "text-blue-400", bg: "bg-blue-500/15" },
  accepted: { color: "text-blue-400", bg: "bg-blue-500/15" },
  canceled: { color: "text-muted-foreground", bg: "bg-muted/50" },
  REVIEW: { color: "text-amber-400", bg: "bg-amber-500/15" },
};

function getStatusStyle(status: string) {
  return STATUS_STYLE[status] ?? { color: "text-muted-foreground", bg: "bg-muted/50" };
}

/* ── Summary card ─────────────────────────────────── */

function SummaryCard({
  label,
  count,
  icon: Icon,
  color,
  bgClass,
  active,
  onClick,
}: {
  label: string;
  count: number;
  icon: typeof Activity;
  color: string;
  bgClass: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <div
      className={cn("pipeline-summary-card", active && "pipeline-summary-card--active")}
      onClick={onClick}
    >
      <div>
        <div className="pipeline-summary-card__label">{label}</div>
        <div className="pipeline-summary-card__value">{count}</div>
      </div>
      <div className={cn("pipeline-summary-card__icon", bgClass)}>
        <Icon className={cn("h-[18px] w-[18px]", color)} />
      </div>
    </div>
  );
}

/* ── Timeline event ───────────────────────────────── */

function EventRow({ event }: { event: ActivityEvent }) {
  const config = EVENT_CONFIG[event.type];
  const statusStyle = getStatusStyle(event.status);
  const Icon = config.icon;

  return (
    <div className="pipeline-event">
      <div className={cn("pipeline-event__icon", config.bgClass)}>
        <Icon className={cn("h-4 w-4", config.color)} />
      </div>
      <div className="pipeline-event__body">
        <div className="pipeline-event__header">
          <span className={cn("pipeline-event__type", config.color)}>
            {config.label}
          </span>
          {event.symbol && (
            <span className="pipeline-event__symbol">{event.symbol}</span>
          )}
          <span
            className={cn(
              "pipeline-event__status",
              statusStyle.bg,
              statusStyle.color,
              event.status === "RUNNING" && "animate-pulse"
            )}
          >
            {event.status}
          </span>
        </div>
        <p className="pipeline-event__detail">{event.detail}</p>
      </div>
      <div className="pipeline-event__time">
        <TimeAgo timestamp={event.timestamp} />
      </div>
    </div>
  );
}

/* ── Background job row ───────────────────────────── */

function BackgroundJobRow({
  name,
  lastRun,
  lastResult,
  intervalSeconds,
}: {
  name: string;
  lastRun: string | null;
  lastResult: string;
  intervalSeconds: number;
}) {
  const isOk = lastResult === "OK";
  const isError = lastResult === "ERROR";
  const isStale =
    lastRun &&
    intervalSeconds > 0 &&
    Date.now() - new Date(lastRun).getTime() > intervalSeconds * 2 * 1000;

  const dotClass = isError
    ? "pipeline-job__status-dot--error"
    : isStale
      ? "pipeline-job__status-dot--warning"
      : isOk
        ? "pipeline-job__status-dot--ok"
        : "pipeline-job__status-dot--unknown";

  const formatName = (n: string) =>
    n.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const formatInterval = (s: number) => {
    if (s <= 0) return "—";
    if (s < 60) return `${s}s`;
    if (s < 3600) return `${Math.round(s / 60)}m`;
    return `${Math.round(s / 3600)}h`;
  };

  return (
    <div className="pipeline-job">
      <div className={cn("pipeline-job__status-dot", dotClass)} />
      <div className="pipeline-job__info">
        <div className="pipeline-job__name">{formatName(name)}</div>
        <div className="pipeline-job__meta">
          <Timer className="h-2.5 w-2.5" />
          <span>{formatInterval(intervalSeconds)}</span>
          {lastRun && (
            <>
              <div className="pipeline-job__meta-sep" />
              <TimeAgo timestamp={lastRun} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Hermes cron job row ──────────────────────────── */

function HermesJobRow({ job }: { job: Record<string, unknown> }) {
  const name = (job.name ?? job.id ?? "unknown") as string;
  const schedule = (job.schedule ?? "") as string;
  const enabled = job.enabled !== false;
  const lastRun = job.last_run as Record<string, unknown> | undefined;
  const lastStatus = (lastRun?.status ?? "unknown") as string;
  const lastStarted = lastRun?.started_at as string | undefined;
  const noAgent = job.no_agent === true;

  const isOk = lastStatus === "success" || lastStatus === "completed";
  const isError = lastStatus === "error" || lastStatus === "failed";
  const isRunning = lastStatus === "running";

  const dotClass = isRunning
    ? "pipeline-job__status-dot--running"
    : isError
      ? "pipeline-job__status-dot--error"
      : isOk
        ? "pipeline-job__status-dot--ok"
        : "pipeline-job__status-dot--unknown";

  return (
    <div className={cn("pipeline-job", !enabled && "opacity-40")}>
      <div className={cn("pipeline-job__status-dot", dotClass)} />
      <div className="pipeline-job__info">
        <div className="pipeline-job__name">
          {name}
          {noAgent && <span className="pipeline-job__tag">script</span>}
        </div>
        <div className="pipeline-job__meta">
          <span className="font-mono">{schedule}</span>
          {lastStarted && (
            <>
              <div className="pipeline-job__meta-sep" />
              <TimeAgo timestamp={lastStarted} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Hermes session row ───────────────────────────── */

function SessionRow({ session }: { session: HermesSession }) {
  const source = session.source ?? "unknown";
  const title = session.title ?? source;
  const created = session.created_at;
  const msgCount = session.message_count;

  const sourceLabel =
    source === "cron" ? "Cron" : source === "api" ? "API" : source === "chat" ? "Chat" : source;

  const sourceColor =
    source === "cron"
      ? "bg-blue-500/15 text-blue-400"
      : source === "api"
        ? "bg-emerald-500/15 text-emerald-400"
        : "bg-muted/50 text-muted-foreground";

  return (
    <Link href={`/chat?thread=${session.id}`} className="pipeline-job group">
      <MessageSquare className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      <div className="pipeline-job__info">
        <div className="pipeline-job__name">
          <span className="truncate">{title}</span>
          <span className={cn("pipeline-job__tag", sourceColor)}>
            {sourceLabel}
          </span>
          <ExternalLink className="h-2.5 w-2.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
        <div className="pipeline-job__meta">
          {msgCount != null && <span>{msgCount} msgs</span>}
          {created && (
            <>
              {msgCount != null && <div className="pipeline-job__meta-sep" />}
              <TimeAgo timestamp={created} />
            </>
          )}
        </div>
      </div>
    </Link>
  );
}

/* ── Loading skeleton ─────────────────────────────── */

function PipelineSkeleton() {
  return (
    <div className="pipeline-desk">
      <div className="pipeline-atmosphere" />
      <div className="pipeline-command-bar" style={{ opacity: 0.4 }}>
        <div className="h-4 w-32 rounded bg-border/40" />
      </div>
      <div className="pipeline-summary-strip" style={{ opacity: 0.3 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="pipeline-summary-card">
            <div>
              <div className="h-2 w-12 rounded bg-border/40 mb-2" />
              <div className="h-6 w-8 rounded bg-border/40" />
            </div>
          </div>
        ))}
      </div>
      <div className="pipeline-desk__body" style={{ opacity: 0.25 }}>
        <div className="pipeline-timeline">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="pipeline-event">
              <div className="pipeline-event__icon bg-border/20" />
              <div className="pipeline-event__body">
                <div className="h-3 w-40 rounded bg-border/40 mb-2" />
                <div className="h-2.5 w-64 rounded bg-border/30" />
              </div>
            </div>
          ))}
        </div>
        <div className="pipeline-rail">
          <div className="pipeline-rail__section" style={{ minHeight: 200 }} />
          <div className="pipeline-rail__section" style={{ minHeight: 200 }} />
        </div>
      </div>
    </div>
  );
}

/* ── Main page ────────────────────────────────────── */

export default function PipelinePage() {
  const [filter, setFilter] = useState<EventFilter>("all");
  const { data: activity, error: actError, isLoading: actLoading } = usePipelineActivity(100);
  const { data: hermes, isLoading: hermesLoading } = useHermesStatus();
  const { data: healthData, isLoading: healthLoading } = useHealthServices() as {
    data: {
      crons: {
        name: string;
        lastRun: string | null;
        nextRun: string | null;
        lastResult: string;
        intervalSeconds: number;
      }[];
    } | undefined;
    isLoading: boolean;
  };

  if (actLoading && hermesLoading && healthLoading) return <PipelineSkeleton />;

  if (actError) {
    return (
      <div className="pipeline-desk">
        <div className="pipeline-atmosphere" />
        <div className="flex items-center justify-center flex-1">
          <EmptyState
            icon={Activity}
            title="Failed to load pipeline data"
            description={actError.message || "Could not fetch pipeline activity."}
          />
        </div>
      </div>
    );
  }

  const events = activity?.events ?? [];
  const counts = activity?.counts ?? {
    scans: 0,
    analyses: 0,
    proposals: 0,
    orders: 0,
    reconciliations: 0,
  };
  const totalEvents = events.length;

  const filteredEvents =
    filter === "all" ? events : events.filter((e) => e.type === filter);

  const crons = healthData?.crons ?? [];
  const hermesJobs = hermes?.jobs ?? [];
  const hermesSessions = (hermes?.sessions ?? []) as HermesSession[];

  const runningCount = events.filter((e) => e.status === "RUNNING").length;
  const errorCount = crons.filter((c) => c.lastResult === "ERROR").length;

  const filterOptions: { key: EventFilter; label: string; count?: number }[] = [
    { key: "all", label: "All" },
    { key: "scan", label: "Scans", count: counts.scans },
    { key: "analysis", label: "Analyses", count: counts.analyses },
    { key: "proposal", label: "Proposals", count: counts.proposals },
    { key: "order", label: "Orders", count: counts.orders },
    { key: "reconciliation", label: "Recon", count: counts.reconciliations },
  ];

  const summaryCards: {
    key: EventFilter;
    label: string;
    count: number;
    icon: typeof Activity;
    color: string;
    bgClass: string;
  }[] = [
    { key: "scan", label: "Scans", count: counts.scans, icon: Search, color: "text-blue-500", bgClass: "bg-blue-500/10" },
    { key: "analysis", label: "Analyses", count: counts.analyses, icon: Microscope, color: "text-purple-500", bgClass: "bg-purple-500/10" },
    { key: "proposal", label: "Proposals", count: counts.proposals, icon: FileText, color: "text-amber-500", bgClass: "bg-amber-500/10" },
    { key: "order", label: "Orders", count: counts.orders, icon: ClipboardList, color: "text-emerald-500", bgClass: "bg-emerald-500/10" },
    { key: "reconciliation", label: "Recon", count: counts.reconciliations, icon: RefreshCw, color: "text-cyan-500", bgClass: "bg-cyan-500/10" },
  ];

  return (
    <div className="pipeline-desk">
      <div className="pipeline-atmosphere" />

      {/* Command bar */}
      <div className="pipeline-command-bar">
        <div className="pipeline-command-bar__title">
          <Workflow className="h-4 w-4 text-accent" />
          Pipeline Activity
        </div>
        <div className="pipeline-command-bar__divider" />
        <div className="pipeline-command-bar__stat">
          <Bot className="h-3.5 w-3.5" />
          <strong>{totalEvents}</strong> events
        </div>
        {runningCount > 0 && (
          <>
            <div className="pipeline-command-bar__divider" />
            <div className="pipeline-command-bar__stat">
              <Zap className="h-3.5 w-3.5 text-amber-500 animate-pulse" />
              <strong className="text-amber-500">{runningCount}</strong> running
            </div>
          </>
        )}
        {errorCount > 0 && (
          <>
            <div className="pipeline-command-bar__divider" />
            <div className="pipeline-command-bar__stat">
              <span className="inline-block h-2 w-2 rounded-full bg-red-500" />
              <strong className="text-red-500">{errorCount}</strong> errors
            </div>
          </>
        )}

        {/* Filter pills */}
        <div className="pipeline-filter-pills">
          {filterOptions.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key === filter ? "all" : f.key)}
              className={cn(
                "pipeline-filter-pill",
                filter === f.key && "pipeline-filter-pill--active"
              )}
            >
              {f.label}
              {f.count != null && f.count > 0 && (
                <span className="pipeline-filter-pill__count">{f.count}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Summary strip */}
      <div className="pipeline-summary-strip">
        {summaryCards.map((card) => (
          <SummaryCard
            key={card.key}
            label={card.label}
            count={card.count}
            icon={card.icon}
            color={card.color}
            bgClass={card.bgClass}
            active={filter === card.key}
            onClick={() => setFilter(card.key === filter ? "all" : card.key)}
          />
        ))}
      </div>

      {/* Two-panel body */}
      <div className="pipeline-desk__body">
        {/* Timeline (left) */}
        <div className="pipeline-timeline">
          {filteredEvents.length === 0 ? (
            <div className="pipeline-timeline__empty">
              <EmptyState
                icon={Activity}
                title="No pipeline activity yet"
                description="Events appear here as the autonomous pipeline runs scans, analyses, and trades."
                mood="waiting"
                compact
              />
            </div>
          ) : (
            filteredEvents.map((event) => (
              <EventRow key={event.id} event={event} />
            ))
          )}
        </div>

        {/* Right rail */}
        <div className="pipeline-rail">
          {/* Hermes cron jobs */}
          <div className="pipeline-rail__section">
            <div className="pipeline-rail__header">
              <Bot className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="pipeline-rail__title">Hermes Cron Jobs</span>
              {hermesJobs.length > 0 && (
                <span className="pipeline-rail__badge bg-accent/10 text-accent">
                  {hermesJobs.length}
                </span>
              )}
            </div>
            <div className="pipeline-rail__list">
              {hermesLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="pipeline-job" style={{ opacity: 0.3 }}>
                    <div className="pipeline-job__status-dot pipeline-job__status-dot--unknown" />
                    <div className="pipeline-job__info">
                      <div className="h-3 w-24 rounded bg-border/40 mb-1" />
                      <div className="h-2 w-16 rounded bg-border/30" />
                    </div>
                  </div>
                ))
              ) : hermesJobs.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                  {hermes?.available === false
                    ? hermes.message ?? "Hermes not configured"
                    : "No cron jobs registered"}
                </div>
              ) : (
                hermesJobs.map((job, i) => (
                  <HermesJobRow
                    key={(job as Record<string, unknown>).id as string ?? i}
                    job={job as Record<string, unknown>}
                  />
                ))
              )}
            </div>
          </div>

          {/* Background jobs */}
          <div className="pipeline-rail__section">
            <div className="pipeline-rail__header">
              <Zap className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="pipeline-rail__title">Background Jobs</span>
              {crons.length > 0 && (
                <span
                  className={cn(
                    "pipeline-rail__badge",
                    errorCount > 0
                      ? "bg-red-500/10 text-red-400"
                      : "bg-green-500/10 text-green-400"
                  )}
                >
                  {crons.filter((c) => c.lastResult === "OK").length}/{crons.length}
                </span>
              )}
            </div>
            <div className="pipeline-rail__list">
              {healthLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="pipeline-job" style={{ opacity: 0.3 }}>
                    <div className="pipeline-job__status-dot pipeline-job__status-dot--unknown" />
                    <div className="pipeline-job__info">
                      <div className="h-3 w-24 rounded bg-border/40 mb-1" />
                      <div className="h-2 w-16 rounded bg-border/30" />
                    </div>
                  </div>
                ))
              ) : crons.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                  No background jobs reported yet
                </div>
              ) : (
                crons.map((cron) => (
                  <BackgroundJobRow
                    key={cron.name}
                    name={cron.name}
                    lastRun={cron.lastRun}
                    lastResult={cron.lastResult}
                    intervalSeconds={cron.intervalSeconds}
                  />
                ))
              )}
            </div>
          </div>

          {/* Agent sessions */}
          {hermesSessions.length > 0 && (
            <div className="pipeline-rail__section">
              <div className="pipeline-rail__header">
                <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="pipeline-rail__title">Agent Sessions</span>
                <span className="pipeline-rail__badge bg-purple-500/10 text-purple-400">
                  {hermesSessions.length}
                </span>
              </div>
              <div className="pipeline-rail__list">
                {hermesSessions.map((session) => (
                  <SessionRow key={session.id} session={session} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
