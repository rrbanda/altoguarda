"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Card, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  useLatestBriefing,
  useBriefings,
  type BriefingData,
} from "@/lib/hooks/use-briefings";
import type { BriefingSection } from "@/lib/services/briefing-service";
import {
  Sun,
  Moon,
  CalendarDays,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileText,
  ChevronRight,
  Bot,
} from "lucide-react";
import Link from "next/link";

/* ── Section status badge ──────────────────────────────────────── */

const statusConfig = {
  OK: { icon: CheckCircle2, color: "text-green-500", bg: "bg-green-500/10" },
  WARNING: { icon: AlertTriangle, color: "text-amber-500", bg: "bg-amber-500/10" },
  CRITICAL: { icon: XCircle, color: "text-red-500", bg: "bg-red-500/10" },
} as const;

function SectionBadge({ status }: { status?: string }) {
  if (!status || !(status in statusConfig)) return null;
  const cfg = statusConfig[status as keyof typeof statusConfig];
  const Icon = cfg.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium", cfg.bg, cfg.color)}>
      <Icon className="h-2.5 w-2.5" />
      {status}
    </span>
  );
}

/* ── Compact briefing card ──────────────────────────────────────── */

function BriefingCard({ briefing, compact }: { briefing: BriefingData; compact?: boolean }) {
  const [expanded, setExpanded] = useState(!compact);
  const hasWarning = briefing.sections.some(
    (s: BriefingSection) => s.status === "WARNING" || s.status === "CRITICAL"
  );

  return (
    <Card
      className={cn(
        "p-3",
        hasWarning && "border-amber-500/30"
      )}
      noHover
    >
      <div
        className="flex items-center justify-between cursor-pointer"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold truncate">
            {briefing.type === "MORNING" ? "☀️" : briefing.type === "EOD" ? "🌙" : "📊"}{" "}
            {briefing.type.replace(/_/g, " ")} — {briefing.targetDate}
          </span>
          {briefing.regime && (
            <span className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-medium shrink-0",
              briefing.regime === "RISK_ON" ? "bg-green-500/10 text-green-500" :
              briefing.regime === "RISK_OFF" ? "bg-red-500/10 text-red-500" :
              "bg-amber-500/10 text-amber-500"
            )}>
              {briefing.regime.replace(/_/g, " ")}
            </span>
          )}
        </div>
        <TimeAgo timestamp={briefing.generatedAt} className="text-[10px] text-muted-foreground shrink-0" />
      </div>

      {briefing.summary && (
        <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2">
          {briefing.summary}
        </p>
      )}

      {expanded && (
        <div className="mt-3 space-y-2 animate-fade-up">
          {briefing.sections.map((section: BriefingSection, i: number) => (
            <div key={i} className="rounded-lg bg-muted/30 p-2.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium">{section.title}</span>
                <SectionBadge status={section.status} />
              </div>
              <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {section.content}
              </p>
            </div>
          ))}

          {briefing.actionItems && briefing.actionItems.length > 0 && (
            <div className="rounded-lg bg-accent/5 p-2.5">
              <span className="text-xs font-medium">Action Items</span>
              <ul className="mt-1 space-y-1">
                {briefing.actionItems.map((item: string, i: number) => (
                  <li key={i} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-accent" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/* ── Latest briefing panel ─────────────────────────────────────── */

function LatestBriefingPanel({
  type,
  label,
  icon: Icon,
}: {
  type: string;
  label: string;
  icon: React.ElementType;
}) {
  const { data, isLoading } = useLatestBriefing(type);
  const briefing = data?.briefing;

  if (isLoading) {
    return <Skeleton className="h-24 rounded-xl" />;
  }

  if (!briefing) {
    return (
      <Card className="p-3" noHover>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
          <span className="text-xs">No {label.toLowerCase()} briefing yet</span>
        </div>
      </Card>
    );
  }

  return <BriefingCard briefing={briefing} compact />;
}

/* ── Recent scan results summary ────────────────────────────────── */

function RecentScansPanel() {
  const today = new Date().toISOString().split("T")[0];
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().split("T")[0];
  const { data, isLoading } = useBriefings({ type: "MORNING", from: weekAgo, to: today });

  if (isLoading) return <Skeleton className="h-16 rounded-xl" />;

  const count = data?.briefings?.length ?? 0;

  return (
    <Card className="p-3" noHover>
      <CardTitle className="text-xs">
        <Bot className="h-3 w-3 inline mr-1.5" />
        Agent Activity (7 days)
      </CardTitle>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-lg font-bold tabular-nums">{count}</div>
          <div className="text-[10px] text-muted-foreground">Briefings</div>
        </div>
        <div>
          <div className="text-lg font-bold tabular-nums">—</div>
          <div className="text-[10px] text-muted-foreground">Scans</div>
        </div>
        <div>
          <div className="text-lg font-bold tabular-nums">—</div>
          <div className="text-[10px] text-muted-foreground">Proposals</div>
        </div>
      </div>
    </Card>
  );
}

/* ── Main Briefings Tab ────────────────────────────────────────── */

export function BriefingsTab() {
  return (
    <div className="h-full overflow-hidden grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 p-4">
      {/* Left: Latest briefings stacked */}
      <div className="flex flex-col gap-3 overflow-y-auto min-h-0">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Latest Briefings</h3>
          <Link
            href="/briefings"
            className="flex items-center gap-1 text-xs text-accent hover:underline"
          >
            All Briefings <ChevronRight className="h-3 w-3" />
          </Link>
        </div>

        <LatestBriefingPanel type="MORNING" label="Morning" icon={Sun} />
        <LatestBriefingPanel type="EOD" label="End of Day" icon={Moon} />
        <LatestBriefingPanel type="WEEKLY" label="Weekly" icon={CalendarDays} />
      </div>

      {/* Right: Agent stats + market context */}
      <div className="flex flex-col gap-3 overflow-y-auto min-h-0">
        <RecentScansPanel />

        <Card className="p-3" noHover>
          <CardTitle className="text-xs">
            <FileText className="h-3 w-3 inline mr-1.5" />
            Briefing Schedule
          </CardTitle>
          <div className="mt-2 space-y-1.5 text-xs text-muted-foreground">
            <div className="flex items-center justify-between">
              <span>☀️ Morning</span>
              <span className="font-mono">8:00 AM ET</span>
            </div>
            <div className="flex items-center justify-between">
              <span>🌙 EOD</span>
              <span className="font-mono">4:15 PM ET</span>
            </div>
            <div className="flex items-center justify-between">
              <span>📊 Weekly</span>
              <span className="font-mono">Sat 10 AM ET</span>
            </div>
            <div className="flex items-center justify-between">
              <span>📈 Monthly</span>
              <span className="font-mono">1st Saturday</span>
            </div>
          </div>
        </Card>

        <EmptyState
          icon={Bot}
          title="Agent Intelligence"
          description="Briefings, scans, and proposals are generated by the AI agent on schedule. As the agent runs, results will appear here automatically."
          compact
          mood="info"
        />
      </div>
    </div>
  );
}
