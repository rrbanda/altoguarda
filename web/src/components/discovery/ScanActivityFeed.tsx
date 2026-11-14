"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  Loader2,
  Radar,
  Sparkles,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ScanStreamState, ScanToolEntry } from "@/lib/hooks/use-scan-stream";

interface Props {
  scan: ScanStreamState;
}

const SCAN_PHASES = [
  { key: "universe", label: "Universe", icon: Globe },
  { key: "prefilter", label: "Bars", icon: Radar },
  { key: "sepa", label: "SEPA", icon: Zap },
  { key: "enrichment", label: "Enrich", icon: Sparkles },
] as const;

type PhaseKey = (typeof SCAN_PHASES)[number]["key"];

const PHASE_ORDER: Record<string, number> = {
  universe: 0,
  prefilter: 1,
  sepa: 2,
  enrich: 3,
  enrichment: 3,
  pipeline: 3,
  "auto-promote": 4,
  invalidate: 2,
  complete: 5,
};

function phaseStatus(
  phaseKey: PhaseKey,
  currentPhase: string | null,
  isComplete: boolean,
): "pending" | "active" | "complete" {
  if (isComplete) return "complete";
  if (!currentPhase) return "pending";
  const current = PHASE_ORDER[currentPhase] ?? -1;
  const target = PHASE_ORDER[phaseKey] ?? -1;
  if (current > target) return "complete";
  if (current === target) return "active";
  return "pending";
}

const TOOL_LABELS: Record<string, string> = {
  get_historical_data: "Fetching price history",
  get_tv_analysis: "Reading TradingView analysis",
  get_stock_latest_quote: "Getting latest quote",
  get_stock_overview: "Pulling stock overview",
  get_company_profile: "Reading company profile",
  get_earnings_calendar: "Checking earnings dates",
  detect_macro_regime: "Assessing market regime",
  get_market_summary: "Reading market summary",
  get_options_chain: "Scanning options chain",
  get_insider_trades: "Checking insider activity",
  get_institutional_holders: "Reviewing institutional holdings",
};

function formatToolName(entry: ScanToolEntry): string {
  if (entry.label) return entry.label;
  return TOOL_LABELS[entry.tool] ?? entry.tool.replace(/_/g, " ");
}

export function ScanActivityFeed({ scan }: Props) {
  const [expanded, setExpanded] = useState(true);
  const feedRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isManualScroll = useRef(false);

  const isEnrichment =
    scan.phase === "enrichment" || scan.phase === "enrich";
  const hasActivity = scan.toolLog.length > 0 || scan.agentText;

  useEffect(() => {
    if (!isManualScroll.current && expanded) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [scan.toolLog.length, expanded]);

  function handleScroll() {
    const el = feedRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    isManualScroll.current = !isAtBottom;
  }

  if (!isEnrichment && !hasActivity && !scan.isComplete) return null;

  return (
    <div className="scan-activity">
      {/* Phase timeline */}
      <div className="scan-activity__timeline">
        <div className="scan-activity__timeline-bar">
          <div
            className="scan-activity__timeline-fill"
            style={{
              width: scan.isComplete
                ? "100%"
                : `${Math.min(100, ((PHASE_ORDER[scan.phase ?? ""] ?? 0) / 4) * 100)}%`,
            }}
          />
        </div>
        <div className="scan-activity__phases">
          {SCAN_PHASES.map((p) => {
            const status = phaseStatus(p.key, scan.phase, scan.isComplete);
            const Icon = p.icon;
            return (
              <div
                key={p.key}
                className={cn("scan-activity__phase-cell", `scan-activity__phase-cell--${status}`)}
              >
                <span className="scan-activity__phase-icon">
                  {status === "active" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : status === "complete" ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Icon className="h-3 w-3" />
                  )}
                </span>
                <span className="scan-activity__phase-label">{p.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tool activity feed */}
      {scan.toolLog.length > 0 && (
        <div className="scan-activity__feed-wrap">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="scan-activity__feed-header"
          >
            <Sparkles className="h-3 w-3 text-accent" />
            <span className="scan-activity__feed-title">Agent Activity</span>
            <span className="scan-activity__feed-count">{scan.toolLog.length} calls</span>
            <span className="flex-1" />
            {expanded ? (
              <ChevronUp className="h-3 w-3 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-3 w-3 text-muted-foreground" />
            )}
          </button>

          {expanded && (
            <div
              ref={feedRef}
              className="scan-activity__feed"
              onScroll={handleScroll}
            >
              {scan.toolLog.map((entry, i) => {
                const isLast = i === scan.toolLog.length - 1;
                const isRunning = isLast && !scan.isComplete && isEnrichment;
                return (
                  <div
                    key={`${entry.tool}-${entry.timestamp}-${i}`}
                    className={cn(
                      "scan-activity__tool-entry",
                      isRunning && "scan-activity__tool-entry--active",
                    )}
                  >
                    <span className="scan-activity__tool-status">
                      {isRunning ? (
                        <Loader2 className="h-3 w-3 animate-spin text-profit" />
                      ) : (
                        <Check className="h-3 w-3 text-muted-foreground" />
                      )}
                    </span>
                    <span className="scan-activity__tool-name">
                      {formatToolName(entry)}
                    </span>
                    {entry.symbol && (
                      <span className="scan-activity__tool-symbol">{entry.symbol}</span>
                    )}
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      )}

      {/* Agent writing stream */}
      {scan.agentText && (
        <div className="scan-activity__writing">
          <div className="scan-activity__writing-header">
            <span className="scan-activity__writing-label">Agent</span>
            {scan.currentSymbol && (
              <span className="scan-activity__writing-symbol">{scan.currentSymbol}</span>
            )}
          </div>
          <p className="scan-activity__writing-text">
            {scan.agentText}
            <span className="scan-activity__cursor" />
          </p>
        </div>
      )}
    </div>
  );
}
