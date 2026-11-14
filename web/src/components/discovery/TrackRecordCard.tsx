"use client";

import { useState } from "react";
import { useTrackRecord } from "@/lib/hooks/use-track-record";
import { Card } from "@/components/ui/Card";

const PERIODS = [
  { value: "30d" as const, label: "30 D" },
  { value: "90d" as const, label: "90 D" },
  { value: "all" as const, label: "All" },
];

export function TrackRecordCard() {
  const [period, setPeriod] = useState<"30d" | "90d" | "all">("all");
  const { data, isLoading } = useTrackRecord(period);

  if (isLoading || !data) {
    return (
      <Card variant="glass" className="p-4" noHover>
        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
      </Card>
    );
  }

  const { totalSurfaced, hitTarget, stoppedOut, expired, stillActive } = data;

  return (
    <Card variant="glass" className="p-4" noHover>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">
          Pipeline Track Record
        </h3>
        <div className="flex gap-0.5 rounded-lg bg-muted/50 p-0.5">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                period === p.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {totalSurfaced === 0 ? (
        <p className="text-xs text-muted-foreground">
          No candidates with trade plans yet. Track record appears after the
          pipeline surfaces setups with entry/stop/target levels.
        </p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-3 gap-3">
            <Metric
              label="Win Rate"
              value={data.winRate != null ? `${data.winRate}%` : "—"}
              color={
                data.winRate != null
                  ? data.winRate >= 50
                    ? "text-profit"
                    : "text-loss"
                  : undefined
              }
            />
            <Metric
              label="Surfaced"
              value={String(totalSurfaced)}
            />
            <Metric
              label="Avg R"
              value={data.avgRMultiple != null ? `${data.avgRMultiple}R` : "—"}
              color={
                data.avgRMultiple != null
                  ? data.avgRMultiple >= 0
                    ? "text-profit"
                    : "text-loss"
                  : undefined
              }
            />
          </div>

          <div className="flex gap-2 text-[11px]">
            <OutcomePill label="Target" count={hitTarget} color="text-profit" />
            <OutcomePill label="Stopped" count={stoppedOut} color="text-loss" />
            <OutcomePill label="Expired" count={expired} color="text-muted-foreground" />
            <OutcomePill label="Active" count={stillActive} color="text-accent" />
          </div>

          {data.bySetupType.length > 0 && (
            <div className="mt-3 space-y-1 border-t border-border/30 pt-2">
              {data.bySetupType
                .filter((s) => s.count > 1)
                .sort((a, b) => b.count - a.count)
                .slice(0, 4)
                .map((s) => (
                  <div
                    key={s.setupType}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <span className="text-muted-foreground">
                      {s.setupType}
                    </span>
                    <span className="tabular-nums">
                      {s.winRate != null && (
                        <span
                          className={
                            s.winRate >= 50 ? "text-profit" : "text-loss"
                          }
                        >
                          {s.winRate}%
                        </span>
                      )}
                      <span className="ml-1.5 text-muted-foreground">
                        ({s.count})
                      </span>
                    </span>
                  </div>
                ))}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function Metric({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className={`text-lg font-bold tabular-nums ${color ?? "text-foreground"}`}>
        {value}
      </div>
    </div>
  );
}

function OutcomePill({
  label,
  count,
  color,
}: {
  label: string;
  count: number;
  color: string;
}) {
  if (count === 0) return null;
  return (
    <span className={`inline-flex items-center gap-1 ${color}`}>
      <span className="font-bold tabular-nums">{count}</span>
      <span className="text-muted-foreground">{label}</span>
    </span>
  );
}
