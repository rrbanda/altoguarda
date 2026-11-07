"use client";

import { cn } from "@/lib/utils";
import { useRiskEvents, type RiskEvent } from "@/lib/hooks/use-risk";

const TYPE_STYLE: Record<string, { bg: string; text: string }> = {
  GATE_ALLOW: { bg: "color-mix(in srgb, var(--color-profit-raw, #10b981) 12%, transparent)", text: "var(--color-profit-raw, #10b981)" },
  GATE_BLOCK: { bg: "color-mix(in srgb, var(--color-loss-raw, #ef4444) 12%, transparent)", text: "var(--color-loss-raw, #ef4444)" },
  BREAKER_WARNING: { bg: "color-mix(in srgb, var(--color-moderate, #f59e0b) 12%, transparent)", text: "var(--color-moderate, #f59e0b)" },
  BREAKER_TRIGGERED: { bg: "color-mix(in srgb, var(--color-loss-raw, #ef4444) 12%, transparent)", text: "var(--color-loss-raw, #ef4444)" },
  REGIME_CHANGE: { bg: "color-mix(in srgb, var(--accent) 12%, transparent)", text: "var(--accent)" },
  KILL_SWITCH: { bg: "color-mix(in srgb, var(--color-loss-raw, #ef4444) 15%, transparent)", text: "var(--color-loss-raw, #ef4444)" },
  STOP_ADJUSTED: { bg: "color-mix(in srgb, var(--accent) 10%, transparent)", text: "var(--text-muted)" },
};

function formatEventTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
    " " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

function eventSummary(e: RiskEvent): string {
  const details = e.details as Record<string, unknown>;
  switch (e.eventType) {
    case "GATE_ALLOW":
      return `Gate ALLOW${e.symbol ? ` — ${e.symbol}` : ""}`;
    case "GATE_BLOCK":
      return `Gate BLOCK${e.symbol ? ` — ${e.symbol}` : ""}${details.reasons ? ` (${(details.reasons as string[]).join(", ")})` : ""}`;
    case "BREAKER_WARNING":
      return `Breaker warning: ${details.breakerName ?? "unknown"}`;
    case "BREAKER_TRIGGERED":
      return `Breaker TRIGGERED: ${details.breakerName ?? "unknown"}`;
    case "REGIME_CHANGE":
      return `Regime → ${details.newRegime ?? "?"}`;
    case "KILL_SWITCH":
      return `Kill switch ${details.action ?? "activated"}`;
    case "STOP_ADJUSTED":
      return `Stop adjusted${e.symbol ? ` — ${e.symbol}` : ""}`;
    default:
      return e.eventType;
  }
}

export function RiskEventLog() {
  const { data, isLoading } = useRiskEvents({ limit: 20 });

  if (isLoading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} style={{ height: 28, borderRadius: 4, background: "var(--border)", opacity: 0.2 }} />
        ))}
      </div>
    );
  }

  if (!data || data.events.length === 0) {
    return (
      <div style={{ color: "var(--text-muted)", fontSize: "0.8125rem", padding: "1rem 0" }}>
        No risk events recorded yet. Events appear when the risk gate evaluates proposals, breakers trip, or regime changes.
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
      {data.events.map((e) => {
        const style = TYPE_STYLE[e.eventType] ?? { bg: "transparent", text: "var(--text-muted)" };
        return (
          <div
            key={e.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.375rem 0.5rem",
              borderRadius: "0.375rem",
              fontSize: "0.6875rem",
              background: style.bg,
            }}
          >
            <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums", flexShrink: 0, width: 90 }}>
              {formatEventTime(e.createdAt)}
            </span>
            <span style={{ color: style.text, fontWeight: 600, flexShrink: 0, minWidth: 0 }}>
              {eventSummary(e)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
