"use client";

import { useId } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ReferenceLine,
  Cell,
} from "recharts";
import { Brain } from "lucide-react";
import { ChartCard } from "@/components/ui/ChartCard";
import {
  CHART_TOOLTIP,
  CHART_TOOLTIP_LABEL,
  CHART_GRID,
  CHART_AXIS,
  CHART_ACTIVE_DOT,
  CHART_ANIMATION,
  CHART_MARGIN,
} from "@/lib/chart/recharts-theme";
import type { TradeReflection, SettlementStats } from "@/lib/hooks/use-reflections";
import { ReflectionCard } from "./ReflectionCard";
import { ReflectionDetailPanel } from "./ReflectionDetailPanel";
import { LessonLibrary } from "./LessonLibrary";

interface RecentReflection {
  tradeDate: string;
  rMultiple: number;
  rawReturn: number;
  alphaReturn: number;
  thesisOutcome: string | null;
  symbol: string;
}

interface MonthlyR {
  month: string;
  totalR: number;
  trades: number;
  avgR: number;
}

type ExtendedStats = SettlementStats & {
  recentReflections?: RecentReflection[];
  monthlyR?: MonthlyR[];
};

interface Props {
  reflections: TradeReflection[];
  stats: ExtendedStats | undefined;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  setupFilter: string | null;
  stageView?: "dashboard" | "timeline";
}

export function ReflectionsStage({
  reflections,
  stats,
  selectedId,
  onSelect,
  setupFilter,
  stageView = "dashboard",
}: Props) {
  const selected = selectedId
    ? reflections.find((r) => r.id === selectedId)
    : null;

  if (selected) {
    return (
      <ReflectionDetailPanel
        reflection={selected}
        onBack={() => onSelect(null)}
      />
    );
  }

  return (
    <div className="space-y-6 p-4">
      {stageView === "dashboard" ? (
        <>
          {stats && (
            <div className="grid gap-4 lg:grid-cols-2">
              <RMultipleTimeline data={stats.recentReflections ?? []} />
              <MonthlyRChart data={stats.monthlyR ?? []} />
            </div>
          )}
          <LessonLibrary reflections={reflections} setupFilter={setupFilter} />
        </>
      ) : (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted-foreground">
            <Brain className="h-4 w-4" />
            Reflection Timeline
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold tabular-nums">
              {reflections.length}
            </span>
          </h2>

          {reflections.length === 0 ? (
            <div className="rounded-lg border border-border p-8 text-center">
              <p className="text-sm text-muted-foreground">
                No reflections match the current filters.
              </p>
            </div>
          ) : (
            reflections.map((r) => (
              <ReflectionCard
                key={r.id}
                reflection={r}
                onSelect={onSelect}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

/* ── R-Multiple Timeline Chart ───────────────────────── */

function RMultipleTimeline({ data }: { data: RecentReflection[] }) {
  const gradientId = useId();

  if (data.length === 0) {
    return (
      <ChartCard title="R-Multiple Timeline" height="h-[180px]">
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
          Chart appears after settled reflections
        </div>
      </ChartCard>
    );
  }

  return (
    <ChartCard title="R-Multiple Timeline" subtitle={`${data.length} trades`} height="h-[180px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-profit)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--color-profit)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid {...CHART_GRID} />
          <XAxis dataKey="tradeDate" {...CHART_AXIS} />
          <YAxis
            {...CHART_AXIS}
            tickFormatter={(v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}R`}
            width={45}
          />
          <RechartsTooltip
            contentStyle={CHART_TOOLTIP}
            labelStyle={CHART_TOOLTIP_LABEL}
            formatter={(value) => {
              const v = Number(value);
              return [`${v >= 0 ? "+" : ""}${v.toFixed(2)}R`, "R-Multiple"];
            }}
          />
          <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="3 3" />
          <Area
            type="monotone"
            dataKey="rMultiple"
            stroke="var(--accent)"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            activeDot={CHART_ACTIVE_DOT}
            dot={(props: Record<string, unknown>) => {
              const { cx, cy, payload } = props as {
                cx: number;
                cy: number;
                payload: RecentReflection;
              };
              const color =
                payload.rMultiple >= 0
                  ? "var(--color-profit)"
                  : "var(--color-loss)";
              return (
                <circle
                  key={`dot-${cx}-${cy}`}
                  cx={cx}
                  cy={cy}
                  r={4}
                  fill={color}
                  stroke="var(--bg-card)"
                  strokeWidth={2}
                />
              );
            }}
            {...CHART_ANIMATION}
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/* ── Monthly R Chart ─────────────────────────────────── */

function MonthlyRChart({ data }: { data: MonthlyR[] }) {
  if (data.length === 0) {
    return (
      <ChartCard title="Monthly R Performance" height="h-[180px]">
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
          Chart appears after settled reflections
        </div>
      </ChartCard>
    );
  }

  return (
    <ChartCard title="Monthly R Performance" subtitle={`${data.length} months`} height="h-[180px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={CHART_MARGIN}>
          <CartesianGrid {...CHART_GRID} vertical={false} />
          <XAxis dataKey="month" {...CHART_AXIS} />
          <YAxis
            {...CHART_AXIS}
            tickFormatter={(v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}R`}
            width={45}
          />
          <RechartsTooltip
            contentStyle={CHART_TOOLTIP}
            labelStyle={CHART_TOOLTIP_LABEL}
            formatter={(value) => {
              const v = Number(value);
              return [`${v >= 0 ? "+" : ""}${v.toFixed(2)}R`, "Total R"];
            }}
          />
          <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="3 3" />
          <Bar dataKey="totalR" radius={[6, 6, 0, 0]} maxBarSize={32} {...CHART_ANIMATION}>
            {data.map((entry, idx) => (
              <Cell
                key={idx}
                fill={entry.totalR >= 0 ? "var(--color-profit)" : "var(--color-loss)"}
                opacity={0.85}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
