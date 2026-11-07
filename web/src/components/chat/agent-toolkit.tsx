"use client";

import { defineToolkit } from "@assistant-ui/react";

const TOOL_LABELS: Record<string, { label: string; emoji: string }> = {
  // Hermes MCP tools
  mcp__momentum_mcp__get_historical_data: { label: "Fetching market data", emoji: "📈" },
  mcp__momentum_mcp__scan_lookup_symbol: { label: "Looking up symbol", emoji: "🔍" },
  mcp__momentum_mcp__get_fundamentals: { label: "Loading fundamentals", emoji: "📊" },
  mcp__momentum_mcp__get_tv_analysis: { label: "Getting analysis", emoji: "🔬" },
  mcp__momentum_mcp__get_news: { label: "Fetching news", emoji: "📰" },
  mcp__momentum_mcp__scan_market: { label: "Scanning market", emoji: "🔍" },
  mcp__momentum_mcp__get_earnings: { label: "Loading earnings", emoji: "💰" },
  mcp__momentum_mcp__get_insider_trades: { label: "Checking insider trades", emoji: "👤" },
  // Hermes internal tools
  tool_search: { label: "Searching tools", emoji: "⚡" },
  tool_describe: { label: "Reading tool details", emoji: "⚡" },
  skill_view: { label: "Loading skill", emoji: "📋" },
};

export function toolMeta(name: string) {
  if (TOOL_LABELS[name]) return TOOL_LABELS[name];
  const short = name
    .replace(/^mcp__momentum_mcp__/, "")
    .replace(/^mcp__[^_]+__/, "")
    .replace(/_/g, " ");
  return { label: short, emoji: "⚙️" };
}

function makeToolEntry(name: string) {
  return {
    type: "backend" as const,
    display: "inline" as const,
    render: (props: Record<string, unknown>) => {
      const { label, emoji } = toolMeta(name);
      const args = (props.args ?? {}) as Record<string, unknown>;
      const status = (props.status ?? { type: "running" }) as { type: string };
      const result = props.result as Record<string, unknown> | undefined;
      const inputLabel = typeof args?.label === "string" ? args.label : label;
      const symbol = typeof args?.symbol === "string" ? args.symbol : "";

      if (status.type === "running") {
        return (
          <div className="my-2 flex items-center gap-2 rounded-xl border border-border/50 bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              <span>{emoji}</span>
              <span>
                {symbol ? `${inputLabel} ${symbol}...` : `${inputLabel}...`}
              </span>
            </span>
          </div>
        );
      }

      if (status.type === "complete" || status.type === "incomplete") {
        const resultLabel =
          typeof result?.label === "string" ? result.label : null;
        return (
          <div className="my-2 flex items-center gap-2 rounded-xl border border-border/50 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="text-profit">&#10003;</span>
              <span>{emoji}</span>
              <span>
                {symbol ? `${inputLabel} ${symbol}` : inputLabel}
                {resultLabel ? ` - ${resultLabel}` : ""}
              </span>
            </span>
          </div>
        );
      }

      return null;
    },
  };
}

const entries: Record<string, ReturnType<typeof makeToolEntry>> = {};
for (const name of Object.keys(TOOL_LABELS)) {
  entries[name] = makeToolEntry(name);
}

export const agentToolkit = defineToolkit(entries);
