"use client";

import { useState } from "react";
import { formatCurrency, formatPct } from "@/lib/utils";
import { useRiskWhatIf, type WhatIfResult } from "@/lib/hooks/use-risk";

export function RiskWhatIf() {
  const [symbol, setSymbol] = useState("");
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");
  const { trigger, data: result, isMutating, error } = useRiskWhatIf();

  const canSubmit = symbol.trim() && parseFloat(entry) > 0 && parseFloat(stop) > 0 && !isMutating;

  function handleSubmit() {
    if (!canSubmit) return;
    trigger({
      symbol: symbol.trim().toUpperCase(),
      entry: parseFloat(entry),
      stop: parseFloat(stop),
      ...(target ? { target: parseFloat(target) } : {}),
    });
  }

  return (
    <div style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
      <h3 style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
        What-If Scenario
      </h3>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "0.5rem" }}>
        <label style={{ fontSize: "0.6875rem" }}>
          <span style={{ color: "var(--text-muted)", display: "block", marginBottom: 2 }}>Symbol</span>
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="AAPL"
            style={{
              width: "100%", padding: "0.375rem 0.5rem", fontSize: "0.8125rem",
              borderRadius: "0.375rem", border: "1px solid var(--border)",
              background: "var(--bg-card)", color: "var(--foreground)",
              fontWeight: 600, textTransform: "uppercase",
            }}
          />
        </label>
        <label style={{ fontSize: "0.6875rem" }}>
          <span style={{ color: "var(--text-muted)", display: "block", marginBottom: 2 }}>Entry</span>
          <input
            type="number"
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            placeholder="150.00"
            step="0.01"
            style={{
              width: "100%", padding: "0.375rem 0.5rem", fontSize: "0.8125rem",
              borderRadius: "0.375rem", border: "1px solid var(--border)",
              background: "var(--bg-card)", color: "var(--foreground)", fontVariantNumeric: "tabular-nums",
            }}
          />
        </label>
        <label style={{ fontSize: "0.6875rem" }}>
          <span style={{ color: "var(--text-muted)", display: "block", marginBottom: 2 }}>Stop</span>
          <input
            type="number"
            value={stop}
            onChange={(e) => setStop(e.target.value)}
            placeholder="145.00"
            step="0.01"
            style={{
              width: "100%", padding: "0.375rem 0.5rem", fontSize: "0.8125rem",
              borderRadius: "0.375rem", border: "1px solid var(--border)",
              background: "var(--bg-card)", color: "var(--foreground)", fontVariantNumeric: "tabular-nums",
            }}
          />
        </label>
        <label style={{ fontSize: "0.6875rem" }}>
          <span style={{ color: "var(--text-muted)", display: "block", marginBottom: 2 }}>Target (opt)</span>
          <input
            type="number"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="160.00"
            step="0.01"
            style={{
              width: "100%", padding: "0.375rem 0.5rem", fontSize: "0.8125rem",
              borderRadius: "0.375rem", border: "1px solid var(--border)",
              background: "var(--bg-card)", color: "var(--foreground)", fontVariantNumeric: "tabular-nums",
            }}
          />
        </label>
      </div>

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!canSubmit}
        style={{
          padding: "0.5rem 1rem", fontSize: "0.8125rem", fontWeight: 600,
          borderRadius: "0.5rem", border: "1px solid var(--border)",
          background: canSubmit ? "var(--accent)" : "var(--border)",
          color: canSubmit ? "white" : "var(--text-muted)",
          cursor: canSubmit ? "pointer" : "not-allowed",
          alignSelf: "flex-start",
        }}
      >
        {isMutating ? "Analyzing..." : "Run Scenario"}
      </button>

      {error && (
        <div style={{ fontSize: "0.75rem", color: "var(--color-loss-raw, #ef4444)" }}>
          {error.message}
        </div>
      )}

      {result && <WhatIfResultView result={result} />}
    </div>
  );
}

function WhatIfResultView({ result }: { result: WhatIfResult }) {
  const { scenario, sizing, gate, portfolio } = result;
  const isAllow = gate.decision === "ALLOW";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
      {/* Gate decision */}
      <div style={{
        padding: "0.625rem 0.75rem", borderRadius: "0.5rem",
        border: `1px solid ${isAllow ? "var(--color-profit-raw, #10b981)" : "var(--color-loss-raw, #ef4444)"}`,
        background: isAllow
          ? "color-mix(in srgb, var(--color-profit-raw, #10b981) 8%, transparent)"
          : "color-mix(in srgb, var(--color-loss-raw, #ef4444) 8%, transparent)",
      }}>
        <div style={{ fontSize: "0.875rem", fontWeight: 700, color: isAllow ? "var(--color-profit-raw, #10b981)" : "var(--color-loss-raw, #ef4444)" }}>
          Gate: {gate.decision}
        </div>
        {gate.reasons.length > 0 && (
          <div style={{ fontSize: "0.6875rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
            {gate.reasons.join(" · ")}
          </div>
        )}
      </div>

      {/* Numbers */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "0.5rem", fontSize: "0.75rem" }}>
        <div>
          <div style={{ color: "var(--text-muted)", fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: "0.1em" }}>Suggested Shares</div>
          <div style={{ fontWeight: 700, fontSize: "1rem", fontVariantNumeric: "tabular-nums" }}>{sizing.suggestedShares}</div>
        </div>
        <div>
          <div style={{ color: "var(--text-muted)", fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: "0.1em" }}>Risk Amount</div>
          <div style={{ fontWeight: 700, fontSize: "1rem", fontVariantNumeric: "tabular-nums" }}>{formatCurrency(scenario.riskAmount)}</div>
          <div style={{ color: "var(--text-muted)", fontSize: "0.625rem" }}>{formatPct(scenario.riskPct)} of equity</div>
        </div>
        <div>
          <div style={{ color: "var(--text-muted)", fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: "0.1em" }}>Heat Impact</div>
          <div style={{ fontWeight: 700, fontSize: "1rem", fontVariantNumeric: "tabular-nums" }}>
            {gate.heatBefore}% → {gate.heatAfter}%
          </div>
        </div>
        <div>
          <div style={{ color: "var(--text-muted)", fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: "0.1em" }}>Portfolio</div>
          <div style={{ fontVariantNumeric: "tabular-nums" }}>
            {formatCurrency(portfolio.equity)} · DD {formatPct(portfolio.drawdownPct)}
          </div>
        </div>
      </div>

      {/* Gate checks */}
      {gate.checks.length > 0 && (
        <div style={{ fontSize: "0.6875rem" }}>
          <div style={{ color: "var(--text-muted)", fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.375rem" }}>
            Gate Checks
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.125rem" }}>
            {gate.checks.map((c) => (
              <div key={c.name} style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
                <span style={{ color: c.passed ? "var(--color-profit-raw, #10b981)" : "var(--color-loss-raw, #ef4444)" }}>
                  {c.passed ? "✓" : "✗"}
                </span>
                <span>{c.name}</span>
                {c.reason && <span style={{ color: "var(--text-muted)" }}>— {c.reason}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
