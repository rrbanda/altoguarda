"use client";

import { Activity, Clock } from "lucide-react";
import { PieChart, Pie, Cell, Tooltip } from "recharts";
import { CHART_TOOLTIP } from "@/lib/chart/recharts-theme";
import type { SettlementStats } from "@/lib/hooks/use-reflections";
import { thesisOutcomeConfig } from "./helpers";

interface Props {
  stats: SettlementStats | undefined;
  selectedSetup: string | null;
  onSetupClick: (setup: string | null) => void;
}

const DONUT_COLORS: Record<string, string> = {
  CONFIRMED: "var(--color-profit-raw)",
  PARTIAL: "var(--accent)",
  INVALIDATED: "var(--color-loss-raw)",
  INCONCLUSIVE: "var(--color-moderate)",
};

export function ReflectionsRail({ stats, selectedSetup, onSetupClick }: Props) {
  if (!stats) return null;

  const donutData = [
    { name: "Confirmed", value: stats.thesisBreakdown.confirmed, key: "CONFIRMED" },
    { name: "Partial", value: stats.thesisBreakdown.partial, key: "PARTIAL" },
    { name: "Invalidated", value: stats.thesisBreakdown.invalidated, key: "INVALIDATED" },
    { name: "Inconclusive", value: stats.thesisBreakdown.inconclusive, key: "INCONCLUSIVE" },
  ].filter((d) => d.value > 0);

  const hasDonutData = donutData.length > 0;

  return (
    <>
      <div className="reflections-metric">
        <div className="reflections-metric__label">Win Rate</div>
        <div
          className="reflections-metric__value"
          style={{ color: stats.winRate >= 50 ? "var(--color-profit-raw)" : "var(--color-loss-raw)" }}
        >
          {stats.winRate.toFixed(0)}%
        </div>
      </div>

      <div className="reflections-metric">
        <div className="reflections-metric__label">Avg R</div>
        <div
          className="reflections-metric__value"
          style={{ color: stats.avgR >= 0 ? "var(--color-profit-raw)" : "var(--color-loss-raw)" }}
        >
          {stats.avgR >= 0 ? "+" : ""}{stats.avgR.toFixed(2)}R
        </div>
      </div>

      <div className="reflections-metric">
        <div className="reflections-metric__label">Thesis Acc.</div>
        <div className="reflections-metric__value">
          {stats.thesisAccuracy.toFixed(0)}%
        </div>
      </div>

      <div className="reflections-metric">
        <div className="reflections-metric__label">Alpha vs SPY</div>
        <div
          className="reflections-metric__value"
          style={{ color: stats.avgAlpha >= 0 ? "var(--color-profit-raw)" : "var(--color-loss-raw)" }}
        >
          {stats.avgAlpha >= 0 ? "+" : ""}{(stats.avgAlpha * 100).toFixed(1)}%
        </div>
      </div>

      <div className="reflections-metric">
        <div className="reflections-metric__label">Trades</div>
        <div className="reflections-metric__value">
          {stats.settled}
          {stats.pending > 0 && (
            <span style={{ fontSize: "0.5625rem", fontWeight: 500, color: "var(--text-muted)", marginLeft: "0.25rem" }}>
              +{stats.pending}
            </span>
          )}
        </div>
      </div>

      <div className="reflections-metric">
        <div className="reflections-metric__label">Loop</div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
          {stats.settled > 0 ? (
            <>
              <Activity style={{ width: 14, height: 14, color: "var(--accent)" }} />
              <span className="reflections-metric__value" style={{ color: "var(--accent)" }}>Active</span>
            </>
          ) : (
            <>
              <Clock style={{ width: 14, height: 14, color: "var(--text-muted)" }} />
              <span className="reflections-metric__value" style={{ color: "var(--text-muted)" }}>Waiting</span>
            </>
          )}
        </div>
      </div>

      {/* Thesis donut — full width */}
      {hasDonutData && (
        <div className="reflections-metric reflections-metric--wide">
          <div className="reflections-metric__label">Thesis Outcomes</div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginTop: "0.25rem" }}>
            <PieChart width={80} height={80}>
              <Pie
                data={donutData}
                cx={38}
                cy={38}
                innerRadius={20}
                outerRadius={34}
                paddingAngle={2}
                dataKey="value"
                stroke="none"
                isAnimationActive={true}
                animationDuration={800}
              >
                {donutData.map((entry) => (
                  <Cell key={entry.key} fill={DONUT_COLORS[entry.key]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${value} trades`]}
                contentStyle={CHART_TOOLTIP}
              />
            </PieChart>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.1875rem" }}>
              {donutData.map((entry) => {
                const cfg = thesisOutcomeConfig(entry.key);
                const total = donutData.reduce((s, d) => s + d.value, 0);
                const pct = total > 0 ? Math.round((entry.value / total) * 100) : 0;
                return (
                  <div key={entry.key} style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                    <div style={{
                      width: 7,
                      height: 7,
                      borderRadius: 2,
                      background: DONUT_COLORS[entry.key],
                      flexShrink: 0,
                    }} />
                    <span style={{ fontSize: "0.5625rem", color: "var(--text-muted)" }}>
                      {cfg.label}
                    </span>
                    <span style={{ fontSize: "0.5625rem", fontWeight: 700, fontVariantNumeric: "tabular-nums", color: "var(--foreground)" }}>
                      {entry.value}
                    </span>
                    <span style={{ fontSize: "0.5rem", color: "var(--text-muted)" }}>
                      ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Setup table — full width */}
      {stats.setupBreakdown.length > 0 && (
        <div className="reflections-metric reflections-metric--wide">
          <div className="reflections-metric__label">Setup Performance</div>
          <table style={{ width: "100%", fontSize: "0.625rem", borderCollapse: "collapse", marginTop: "0.25rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid color-mix(in srgb, var(--border) 50%, transparent)" }}>
                <th style={{ textAlign: "left", paddingBottom: "0.1875rem", fontWeight: 600, color: "var(--text-muted)", fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Setup
                </th>
                <th style={{ textAlign: "right", paddingBottom: "0.1875rem", fontWeight: 600, color: "var(--text-muted)", fontSize: "0.5625rem" }}>
                  #
                </th>
                <th style={{ textAlign: "right", paddingBottom: "0.1875rem", fontWeight: 600, color: "var(--text-muted)", fontSize: "0.5625rem" }}>
                  Win%
                </th>
                <th style={{ textAlign: "right", paddingBottom: "0.1875rem", fontWeight: 600, color: "var(--text-muted)", fontSize: "0.5625rem" }}>
                  Avg R
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.setupBreakdown
                .sort((a, b) => b.trades - a.trades)
                .map((s) => {
                  const isSelected = selectedSetup === s.setup;
                  return (
                    <tr
                      key={s.setup}
                      onClick={() => onSetupClick(isSelected ? null : s.setup)}
                      style={{
                        cursor: "pointer",
                        borderBottom: "1px solid color-mix(in srgb, var(--border) 30%, transparent)",
                        background: isSelected ? "color-mix(in srgb, var(--accent) 8%, transparent)" : undefined,
                        transition: "background 0.15s ease",
                      }}
                    >
                      <td style={{ padding: "0.1875rem 0.125rem 0.1875rem 0", fontWeight: 600 }}>
                        {s.setup}
                      </td>
                      <td style={{ textAlign: "right", padding: "0.1875rem 0", fontVariantNumeric: "tabular-nums" }}>
                        {s.trades}
                      </td>
                      <td style={{
                        textAlign: "right",
                        padding: "0.1875rem 0",
                        fontVariantNumeric: "tabular-nums",
                        fontWeight: 600,
                        color: s.winRate >= 50 ? "var(--color-profit-raw)" : "var(--color-loss-raw)",
                      }}>
                        {s.winRate.toFixed(0)}%
                      </td>
                      <td style={{
                        textAlign: "right",
                        padding: "0.1875rem 0",
                        fontVariantNumeric: "tabular-nums",
                        fontWeight: 600,
                        color: s.avgR >= 0 ? "var(--color-profit-raw)" : "var(--color-loss-raw)",
                      }}>
                        {s.avgR >= 0 ? "+" : ""}{s.avgR.toFixed(2)}R
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
