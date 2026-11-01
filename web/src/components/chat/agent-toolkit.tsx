"use client";

import { defineToolkit } from "@assistant-ui/react";

const TOOL_LABELS: Record<string, { label: string; emoji: string }> = {
  // Trading tools
  get_portfolio: { label: "Fetching portfolio", emoji: "📊" },
  scan_market: { label: "Scanning for setups", emoji: "🔍" },
  evaluate_setup: { label: "Evaluating candidate", emoji: "📈" },
  get_account: { label: "Loading account", emoji: "🏦" },
  analyze_breadth: { label: "Analyzing breadth", emoji: "📉" },
  get_stock_bars: { label: "Loading chart data", emoji: "📊" },
  create_order: { label: "Preparing order", emoji: "📝" },
  get_orders: { label: "Fetching orders", emoji: "📋" },
  assess_regime: { label: "Assessing regime", emoji: "🌡️" },
  get_quote: { label: "Getting quote", emoji: "💰" },
  morning_briefing: { label: "Preparing briefing", emoji: "☀️" },
  risk_summary: { label: "Calculating risk", emoji: "🛡️" },
  trail_stop: { label: "Trailing stop", emoji: "🔒" },
  weekly_review: { label: "Running weekly review", emoji: "📅" },
  // Hermes general tools
  terminal: { label: "Running command", emoji: "💻" },
  read_file: { label: "Reading file", emoji: "📄" },
  write_file: { label: "Writing file", emoji: "✏️" },
  patch_file: { label: "Patching file", emoji: "🔧" },
  web_search: { label: "Searching the web", emoji: "🔍" },
  web_extract: { label: "Extracting page content", emoji: "🌐" },
  python: { label: "Running Python", emoji: "🐍" },
  delegate_task: { label: "Delegating to subagent", emoji: "🤖" },
  kanban: { label: "Managing tasks", emoji: "📋" },
  memory: { label: "Remembering", emoji: "🧠" },
  vision: { label: "Analyzing image", emoji: "👁️" },
  clarify: { label: "Asking for clarification", emoji: "❓" },
};

function toolMeta(name: string) {
  return (
    TOOL_LABELS[name] ?? { label: name.replace(/_/g, " "), emoji: "⚙️" }
  );
}

function AgentToolUI({
  toolName,
  args,
  status,
  result,
}: {
  toolName: string;
  args: Record<string, unknown>;
  status: { type: string };
  result?: Record<string, unknown>;
}) {
  const { label, emoji } = toolMeta(toolName);
  const command =
    typeof args?.command === "string" ? args.command : "";
  const resultSummary =
    typeof result?.summary === "string" ? result.summary : null;
  const duration =
    typeof result?.duration_s === "number" ? result.duration_s : null;

  if (status.type === "running") {
    return (
      <div className="my-2 flex items-center gap-2 rounded-xl border border-border/50 bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
          <span>{emoji}</span>
          <span>{command || `${label}\u2026`}</span>
        </span>
      </div>
    );
  }

  if (status.type === "complete" || status.type === "incomplete") {
    return (
      <div className="my-2 flex items-center gap-2 rounded-xl border border-border/50 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="text-profit">✓</span>
          <span>{emoji}</span>
          <span>
            {command || label}
            {resultSummary ? ` — ${resultSummary}` : ""}
          </span>
        </span>
        {duration !== null && (
          <span className="ml-auto tabular-nums text-muted-foreground/60">
            {duration < 1
              ? `${Math.round(duration * 1000)}ms`
              : `${duration.toFixed(1)}s`}
          </span>
        )}
      </div>
    );
  }

  return null;
}

const AGENT_TOOLS = [
  // Trading tools (Altoguarda MCP)
  "get_portfolio",
  "scan_market",
  "evaluate_setup",
  "get_account",
  "analyze_breadth",
  "get_stock_bars",
  "create_order",
  "get_orders",
  "assess_regime",
  "get_quote",
  "morning_briefing",
  "risk_summary",
  "trail_stop",
  "weekly_review",
  // Hermes general tools
  "terminal",
  "read_file",
  "write_file",
  "patch_file",
  "web_search",
  "web_extract",
  "python",
  "delegate_task",
  "kanban",
  "memory",
  "vision",
  "clarify",
] as const;

type ToolkitMap = Record<
  string,
  {
    type: "backend";
    display: "inline";
    render: (props: Record<string, unknown>) => React.ReactNode;
  }
>;

const entries: ToolkitMap = {};
for (const name of AGENT_TOOLS) {
  entries[name] = {
    type: "backend" as const,
    display: "inline" as const,
    render: (props: Record<string, unknown>) => (
      <AgentToolUI
        toolName={name}
        args={(props.args ?? {}) as Record<string, unknown>}
        status={
          (props.status ?? { type: "running" }) as { type: string }
        }
        result={props.result as Record<string, unknown> | undefined}
      />
    ),
  };
}

export const agentToolkit = defineToolkit(entries);
