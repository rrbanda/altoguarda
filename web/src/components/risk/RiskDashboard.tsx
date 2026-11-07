"use client";

import { formatCurrency, formatPct } from "@/lib/utils";
import { useRiskHistory } from "@/lib/hooks/use-risk";
import { EquityCurveChart } from "./EquityCurveChart";
import { RiskEventLog } from "./RiskEventLog";
import type { RiskResponse } from "@/lib/hooks/use-risk";

interface Props {
  data: RiskResponse;
  isLoading: boolean;
}

export function RiskDashboard({ data }: Props) {
  const { positionHeat, sectorExposure, circuitBreakers } = data;
  const { data: historyData } = useRiskHistory(90);

  return (
    <div style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
      {/* Equity Curve */}
      <section>
        <h3 style={{ fontSize: "0.625rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "0.5rem" }}>
          Equity Curve
        </h3>
        <EquityCurveChart snapshots={historyData?.snapshots ?? []} />
      </section>

      {/* Circuit Breakers */}
      <section>
        <h3 style={{ fontSize: "0.625rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "0.5rem" }}>
          Circuit Breakers
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.5rem" }}>
          {circuitBreakers.map((cb) => (
            <div
              key={cb.name}
              style={{
                padding: "0.5rem 0.75rem",
                borderRadius: "0.5rem",
                border: "1px solid color-mix(in srgb, var(--border) 50%, transparent)",
                background: cb.status === "TRIGGERED" ? "color-mix(in srgb, var(--color-loss-raw, #ef4444) 10%, transparent)" :
                  cb.status === "WARNING" ? "color-mix(in srgb, var(--color-moderate, #f59e0b) 8%, transparent)" : "transparent",
              }}
            >
              <div style={{ fontSize: "0.5625rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
                {cb.name}
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "0.25rem", marginTop: "0.125rem" }}>
                <span style={{
                  fontSize: "0.875rem", fontWeight: 700, fontVariantNumeric: "tabular-nums",
                  color: cb.status === "TRIGGERED" ? "var(--color-loss-raw, #ef4444)" :
                    cb.status === "WARNING" ? "var(--color-moderate, #f59e0b)" : "var(--foreground)",
                }}>
                  {cb.status}
                </span>
              </div>
              <div style={{ height: 4, borderRadius: 2, background: "color-mix(in srgb, var(--border) 30%, transparent)", marginTop: "0.375rem", overflow: "hidden" }}>
                <div style={{
                  height: "100%", borderRadius: 2, width: `${Math.min((cb.current / (cb.limit || 1)) * 100, 100)}%`,
                  background: cb.status === "TRIGGERED" ? "var(--color-loss-raw, #ef4444)" :
                    cb.status === "WARNING" ? "var(--color-moderate, #f59e0b)" : "var(--color-profit-raw, #10b981)",
                  transition: "width 0.4s ease",
                }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Position Heat Breakdown */}
      {positionHeat.length > 0 && (
        <section>
          <h3 style={{ fontSize: "0.625rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "0.5rem" }}>
            Heat by Position
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {positionHeat.map((p) => (
              <div key={p.symbol}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.75rem", marginBottom: "0.25rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ fontWeight: 700 }}>{p.symbol}</span>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.625rem" }}>
                      {p.sector ?? "—"}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ fontWeight: 600 }}>{formatPct(p.heatPct * 100)}</span>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.625rem" }}>
                      {formatCurrency(p.riskAmount)}
                    </span>
                  </div>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: "color-mix(in srgb, var(--border) 30%, transparent)", overflow: "hidden" }}>
                  <div style={{
                    height: "100%", borderRadius: 3,
                    width: `${Math.min((p.heatPct / 0.05) * 100, 100)}%`,
                    background: p.heatPct > 0.02 ? "var(--color-loss-raw, #ef4444)" :
                      p.heatPct > 0.01 ? "var(--color-moderate, #f59e0b)" : "var(--color-profit-raw, #10b981)",
                    transition: "width 0.4s ease",
                  }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sector Exposure */}
      {Object.keys(sectorExposure).length > 0 && (
        <section>
          <h3 style={{ fontSize: "0.625rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "0.5rem" }}>
            Sector Exposure
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {Object.entries(sectorExposure)
              .sort(([, a], [, b]) => b.pct - a.pct)
              .map(([sector, { pct, count }]) => (
                <div key={sector}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", marginBottom: "0.25rem" }}>
                    <span>{sector}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--text-muted)" }}>
                      {formatPct(pct * 100)} · {count} pos
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: "color-mix(in srgb, var(--border) 30%, transparent)", overflow: "hidden" }}>
                    <div style={{
                      height: "100%", borderRadius: 3, width: `${Math.min(pct * 100, 100)}%`,
                      background: "var(--accent)", transition: "width 0.4s ease",
                    }} />
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Risk Event Log */}
      <section>
        <h3 style={{ fontSize: "0.625rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)", marginBottom: "0.5rem" }}>
          Risk Events
        </h3>
        <RiskEventLog />
      </section>

      {/* Empty state */}
      {positionHeat.length === 0 && Object.keys(sectorExposure).length === 0 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 100, color: "var(--text-muted)", fontSize: "0.8125rem" }}>
          No open positions — heat and sector charts appear when you have active trades.
        </div>
      )}
    </div>
  );
}
