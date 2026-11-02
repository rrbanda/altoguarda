"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Radar, AlertTriangle, Play, Loader2, TrendingUp,
  Clock, ArrowUpRight, BarChart3, Target, Ban,
  Brain, Eye, FileText, Microscope, Square, X,
  ChevronRight, Shield, Calendar, Zap, Activity,
  DollarSign, Lock, LayoutGrid, List,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Progress } from "@/components/ui/Progress";
import { Skeleton, TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { PriceChart, type PriceLine } from "@/components/ui/PriceChart";
import {
  useDiscovery, useTriggerScan,
  type ScanCandidateRow,
} from "@/lib/hooks/use-discovery";
import { useTriggerAnalysis } from "@/lib/hooks/use-analysis";
import { useScanStream, type ScanCandidate } from "@/lib/hooks/use-scan-stream";
import { useMarketRegime } from "@/lib/hooks/use-market-regime";
import { useChartData } from "@/lib/hooks/use-chart-data";
import { RegimeSidebar } from "@/components/discovery/RegimeSidebar";
import { SepaChecklist } from "@/components/discovery/SepaChecklist";
import { ActionQueueTabs, type QueueFilter } from "@/components/discovery/ActionQueueTabs";
import { SectorStrip } from "@/components/discovery/SectorStrip";
import { ScanHeroBanner } from "@/components/discovery/ScanHeroBanner";
import { MiniChartGrid } from "@/components/discovery/MiniChartGrid";
import { MarketHealthStrip } from "@/components/discovery/MarketHealthStrip";

/* ── Helpers ──────────────────────────────────────────────── */

function setupBadgeColor(setup: string): string {
  const map: Record<string, string> = {
    VCP: "bg-accent/10 text-accent",
    PULLBACK: "bg-regime-moderate/10 text-regime-moderate",
    BREAKOUT: "bg-profit/10 text-profit",
    PEAD: "bg-regime-cautious/10 text-regime-cautious",
    RS_LEADER: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    CANSLIM: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
  };
  return map[setup] ?? "bg-muted text-muted-foreground";
}

function queueBadgeStyle(queue: string | null): string {
  const map: Record<string, string> = {
    ACTIONABLE: "bg-profit/10 text-profit border-profit/30",
    SETTING_UP: "bg-accent/10 text-accent border-accent/30",
    EARLY_STAGE: "bg-muted text-muted-foreground border-border",
    EXTENDED: "bg-regime-cautious/10 text-regime-cautious border-regime-cautious/30",
    DAMAGED: "bg-loss/10 text-loss border-loss/30",
  };
  return map[queue ?? ""] ?? "bg-muted text-muted-foreground border-border";
}

function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-regime-moderate";
  if (score >= 40) return "text-regime-cautious";
  return "text-loss";
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function volumeIcon(signal: string | null) {
  if (signal === "ACCUMULATION") return <span className="inline-flex items-center gap-1 text-xs font-medium text-profit"><TrendingUp className="h-3 w-3" /> Accum</span>;
  if (signal === "DISTRIBUTION") return <span className="inline-flex items-center gap-1 text-xs font-medium text-loss"><TrendingUp className="h-3 w-3 rotate-180" /> Dist</span>;
  return <span className="text-xs text-muted-foreground">Neutral</span>;
}

/* ── Score Bar ──────────────────────────────────────────── */

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            score >= 80 ? "bg-profit" : score >= 60 ? "bg-regime-moderate" : score >= 40 ? "bg-regime-cautious" : "bg-loss"
          )}
          style={{ width: `${Math.min(score, 100)}%` }}
        />
      </div>
      <span className={cn("text-xs font-bold tabular-nums", scoreColor(score))}>{score}</span>
    </div>
  );
}

/* ── Live Scan Progress (kept from original) ──────────── */

const TOOL_LABELS: Record<string, { icon: string; label: string }> = {
  get_tv_analysis: { icon: "📊", label: "TradingView Analysis" },
  get_fundamentals: { icon: "📈", label: "Fundamentals Check" },
  get_historical_data: { icon: "📉", label: "Historical Price Data" },
  analyze_technicals: { icon: "🔬", label: "Technical Analysis" },
  detect_macro_regime: { icon: "🌍", label: "Macro Regime Detection" },
  analyze_breadth: { icon: "📋", label: "Market Breadth" },
};

function formatToolName(tool: string): { icon: string; label: string } {
  const key = tool.replace(/^mcp__momentum_mcp__/, "");
  if (TOOL_LABELS[key]) return TOOL_LABELS[key];
  const label = key.replace(/_/g, " ").replace(/^(get|analyze|detect|fetch) /, "");
  return { icon: "🔧", label: label.charAt(0).toUpperCase() + label.slice(1) };
}

const PHASE_LABELS: Record<string, { icon: string; label: string }> = {
  market_closed: { icon: "🌙", label: "Market Closed" },
  universe: { icon: "🌐", label: "Building Universe" },
  prefilter: { icon: "📊", label: "Fetching Price Data" },
  sepa: { icon: "✅", label: "SEPA Pre-Filter" },
  enrichment: { icon: "🤖", label: "AI Enrichment" },
};

function LiveScanProgress({ stream, isConnected, onStop, isCancelling, scanResult }: {
  stream: ReturnType<typeof useScanStream>;
  isConnected: boolean;
  onStop: () => void;
  isCancelling: boolean;
  scanResult?: { noTradeReason?: string | null; regime?: string | null; scanDurationMs?: number | null; universeSize?: number | null; qualifiedCount?: number | null } | null;
}) {
  const { candidates, currentSymbol, progress, total, lastTool, lastToolLabel, agentText, elapsedSeconds, phase, phaseMessage } = stream;
  const pct = total > 0 ? Math.round((progress / total) * 100) : 0;
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  const toolInfo = lastTool ? formatToolName(lastTool) : null;
  const scoredCount = candidates.filter((c) => c.status === "scored" || c.status === "done").length;
  const analyzingCount = candidates.filter((c) => c.status === "analyzing").length;
  const qualifiedCount = candidates.filter((c) => c.status === "scored" && c.result && c.result.score >= 50).length;
  const phaseInfo = phase ? PHASE_LABELS[phase] ?? { icon: "⚙️", label: phase } : null;

  // Pipeline step indicators
  const steps = [
    { key: "universe", label: "Universe", done: total > 0 },
    { key: "prefilter", label: "Pre-filter", done: phase === "sepa" || phase === "enrichment" },
    { key: "sepa", label: "SEPA", done: phase === "enrichment" },
    { key: "enrichment", label: "AI Analysis", done: false },
  ];

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-accent/20 bg-gradient-to-br from-accent/[0.06] via-transparent to-profit/[0.03]">
        {/* Subtle animated background */}
        <div className="absolute inset-0 opacity-[0.03]">
          <div className="absolute top-0 left-0 h-32 w-32 rounded-full bg-accent blur-3xl animate-float-1" />
          <div className="absolute bottom-0 right-0 h-24 w-24 rounded-full bg-profit blur-3xl animate-float-2" />
        </div>

        <div className="relative p-5 space-y-4">
          {/* Header row */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("relative rounded-xl p-2.5", stream.isComplete ? "bg-profit/10" : "bg-accent/10")}>
                <Radar className={cn("h-6 w-6", stream.isComplete ? "text-profit" : "text-accent animate-spin")} style={stream.isComplete ? undefined : { animationDuration: "3s" }} />
                {!stream.isComplete && <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-profit ring-2 ring-card animate-pulse" />}
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  {stream.isComplete ? (
                    <>Scan Complete — <span className={qualifiedCount > 0 ? "text-profit" : "text-muted-foreground"}>{qualifiedCount > 0 ? `${qualifiedCount} qualified` : "No candidates qualified"}</span></>
                  ) : total > 0 ? (
                    <>Scanning <span className="gradient-text">{total} candidates</span></>
                  ) : (
                    "Initializing scan…"
                  )}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {stream.isComplete
                    ? (qualifiedCount > 0
                        ? "Loading results…"
                        : phaseMessage || "Check the status banner below for details.")
                    : (phaseMessage || "Starting pipeline…")}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Timer — shows elapsed during scan, final time when complete */}
              <div className="text-right">
                <span className={cn(
                  "text-base font-bold tabular-nums",
                  stream.isComplete ? "text-muted-foreground/50" : "text-muted-foreground"
                )}>
                  {mins}:{secs.toString().padStart(2, "0")}
                </span>
                {isConnected && !stream.isComplete && (
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-profit animate-pulse" />
                    <span className="text-[10px] text-profit font-semibold tracking-wide">LIVE</span>
                  </div>
                )}
                {stream.isComplete && (
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <span className="text-[10px] text-muted-foreground font-medium">DONE</span>
                  </div>
                )}
              </div>
              {/* Stop button — only while scan is running */}
              {!stream.isComplete && !stream.error && (
                <button onClick={onStop} disabled={isCancelling} className="inline-flex items-center gap-1.5 rounded-lg border border-loss/30 bg-loss/10 px-3 py-1.5 text-xs font-medium text-loss transition-all hover:bg-loss/20 tap-scale disabled:opacity-50">
                  {isCancelling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3 w-3 fill-current" />}
                  Stop
                </button>
              )}
            </div>
          </div>

          {/* Pipeline steps indicator */}
          <div className="flex items-center gap-1">
            {steps.map((step, i) => (
              <div key={step.key} className="flex items-center gap-1">
                {i > 0 && <div className={cn("h-px w-4", step.done || phase === step.key ? "bg-accent" : "bg-border")} />}
                <div className={cn(
                  "flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium transition-all",
                  phase === step.key ? "bg-accent/15 text-accent ring-1 ring-accent/30" :
                  step.done ? "bg-profit/10 text-profit" :
                  "bg-muted/30 text-muted-foreground"
                )}>
                  {step.done && <span className="text-[10px]">✓</span>}
                  {phase === step.key && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                  {step.label}
                </div>
              </div>
            ))}
          </div>

          {/* Stats row */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1">
              <BarChart3 className="h-3.5 w-3.5 text-accent" />
              <span className="text-xs font-semibold tabular-nums">{progress}/{total}</span>
              <span className="text-[10px] text-muted-foreground">processed</span>
            </div>
            {scoredCount > 0 && (
              <div className="flex items-center gap-1.5 rounded-lg bg-profit/10 px-2.5 py-1">
                <TrendingUp className="h-3.5 w-3.5 text-profit" />
                <span className="text-xs font-semibold tabular-nums text-profit">{scoredCount}</span>
                <span className="text-[10px] text-profit/70">passed</span>
              </div>
            )}
            {analyzingCount > 0 && (
              <div className="flex items-center gap-1.5 rounded-lg bg-accent/10 px-2.5 py-1">
                <Microscope className="h-3.5 w-3.5 text-accent" />
                <span className="text-xs font-semibold tabular-nums text-accent">{analyzingCount}</span>
                <span className="text-[10px] text-accent/70">analyzing</span>
              </div>
            )}
            {qualifiedCount > 0 && (
              <div className="flex items-center gap-1.5 rounded-lg bg-profit/10 px-2.5 py-1">
                <Target className="h-3.5 w-3.5 text-profit" />
                <span className="text-xs font-semibold tabular-nums text-profit">{qualifiedCount}</span>
                <span className="text-[10px] text-profit/70">qualified</span>
              </div>
            )}
            <div className="ml-auto text-sm font-bold tabular-nums text-accent">{pct}%</div>
          </div>

          {/* Progress bar */}
          <Progress value={pct} className="h-2" />

          {/* Reason card — shown when scan is complete and there's a reason */}
          {stream.isComplete && scanResult?.noTradeReason && (
            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 mt-1">
              <p className="text-xs leading-relaxed text-foreground/70">
                {scanResult.noTradeReason}
              </p>
              {(scanResult.universeSize || scanResult.scanDurationMs) && (
                <p className="text-[10px] text-muted-foreground mt-1.5">
                  {scanResult.universeSize ? `${scanResult.universeSize} stocks scanned` : ""}
                  {scanResult.qualifiedCount != null ? ` · ${scanResult.qualifiedCount} passed pre-filter` : ""}
                  {scanResult.scanDurationMs ? ` · ${(scanResult.scanDurationMs / 1000).toFixed(1)}s` : ""}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Active tool detail card */}
      {(toolInfo || agentText) && currentSymbol && (
        <Card className="overflow-hidden p-0 animate-fade-up" noHover>
          <div className="h-1 progress-gradient-accent" />
          <div className="p-4 space-y-2">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-accent/10 p-2">
                <Microscope className="h-5 w-5 text-accent animate-persona-working" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold">{currentSymbol}</span>
                  {toolInfo && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                      {toolInfo.icon} {toolInfo.label}
                    </span>
                  )}
                </div>
                {lastToolLabel && <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{lastToolLabel}</p>}
              </div>
              <Loader2 className="h-4 w-4 text-accent animate-spin shrink-0" />
            </div>
            {agentText && (
              <div className="rounded-lg bg-muted/40 px-3 py-2">
                <p className="text-[11px] leading-relaxed text-foreground/70 line-clamp-2">{agentText}</p>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Stock chip grid — shows ALL universe stocks with their status */}
      {candidates.length > 0 && (
        <div className="rounded-2xl border border-border/50 bg-card/50 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Candidate Universe
            </span>
            <span className="text-[10px] text-muted-foreground tabular-nums">
              {scoredCount} of {total} complete
            </span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-7 md:grid-cols-8 lg:grid-cols-10 gap-2 auto-rows-fr">
            {candidates.map((c, idx) => (
              <ScanStockChip key={c.symbol} candidate={c} isCurrent={c.symbol === currentSymbol} index={idx + 1} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ScanStockChip({ candidate: c, isCurrent, index }: { candidate: ScanCandidate; isCurrent: boolean; index: number }) {
  const isScored = c.status === "scored" || c.status === "done";
  const hasGoodScore = isScored && c.result && c.result.score >= 50;
  const isFiltered = isScored && c.result && (c.result.setupType === "FILTERED" || c.result.setupType === "SKIP");
  const isQualified = isScored && c.result && c.result.score >= 50 && !isFiltered;

  return (
    <div className={cn(
      "relative flex flex-col items-center justify-center rounded-xl border min-h-[68px] px-1 py-2 text-center transition-all duration-300",
      isCurrent && "border-accent/50 bg-accent/10 shadow-md shadow-accent/10 scale-[1.03] z-10",
      isQualified && !isCurrent && "border-profit/30 bg-profit/[0.06]",
      isFiltered && !isCurrent && "border-loss/20 bg-loss/[0.03] opacity-60",
      isScored && !isQualified && !isFiltered && !isCurrent && "border-border/40 bg-muted/20",
      c.status === "pending" && "border-border/40 bg-muted/20",
      c.status === "analyzing" && !isCurrent && "border-accent/20 bg-accent/[0.04]",
    )}>
      {isCurrent && <div className="absolute inset-0 rounded-xl ring-1 ring-accent/40 animate-pulse" />}
      <span className="absolute top-1 left-1.5 text-[8px] font-medium text-muted-foreground/50 tabular-nums">{index}</span>

      {/* Source badge */}
      {c.source && !isScored && (
        <span className="absolute top-1 right-1.5 text-[7px] font-medium text-muted-foreground/40">
          {c.source === "gainer" ? "↑" : c.source === "most_active" ? "♦" : c.source === "oversold" ? "↓" : ""}
        </span>
      )}

      <span className={cn(
        "text-xs font-bold leading-tight tracking-wide",
        isCurrent && "text-accent",
        isQualified && !isCurrent && "text-profit",
        isFiltered && "text-loss/60",
        isScored && !isQualified && !isFiltered && !isCurrent && "text-foreground/50",
        c.status === "pending" && "text-foreground/60",
        c.status === "analyzing" && !isCurrent && "text-accent/80"
      )}>{c.symbol}</span>

      <div className="mt-1 flex flex-col items-center justify-center min-h-[20px]">
        {c.status === "analyzing" && <Loader2 className="h-3.5 w-3.5 text-accent animate-spin" />}
        {isScored && c.result && !isFiltered && (
          <span className={cn(
            "text-[11px] font-bold tabular-nums",
            c.result.score >= 80 ? "text-profit" :
            c.result.score >= 50 ? "text-regime-moderate" :
            "text-muted-foreground"
          )}>
            {c.result.score}
          </span>
        )}
        {isFiltered && c.result && (
          <span className="text-[8px] font-medium text-loss/60 leading-tight text-center px-0.5">
            {c.result.trendStatus && c.result.trendStatus.length > 20
              ? c.result.trendStatus.slice(0, 18) + "…"
              : c.result.trendStatus ?? "Filtered"}
          </span>
        )}
        {c.status === "pending" && <span className="text-[10px] text-muted-foreground">—</span>}
      </div>

      {/* SEPA pass count for scored stocks */}
      {isScored && c.result && c.result.sepaPassCount != null && !isFiltered && (
        <span className="text-[8px] text-muted-foreground tabular-nums">
          SEPA {c.result.sepaPassCount}/8
        </span>
      )}
    </div>
  );
}

/* ── Candidate Detail Panel (Slide-out) ──────────────── */

function CandidateDetailPanel({ candidate: c, onClose, onAnalyze, isAnalyzing }: {
  candidate: ScanCandidateRow;
  onClose: () => void;
  onAnalyze: (symbol: string) => void;
  isAnalyzing: boolean;
}) {
  const { candles, isLoading: chartLoading } = useChartData(c.symbol);
  const price = c.currentPrice != null ? parseFloat(c.currentPrice) : null;
  const rr = c.rewardToRisk != null ? parseFloat(c.rewardToRisk) : null;
  const stop = c.stopArea ? parseFloat(c.stopArea.replace(/[^0-9.]/g, "")) : null;
  const target = c.targetArea ? parseFloat(c.targetArea.replace(/[^0-9.]/g, "")) : null;
  const riskPct = price && stop ? (((price - stop) / price) * 100).toFixed(1) : null;
  const gainPct = price && target ? (((target - price) / price) * 100).toFixed(1) : null;

  const chartLines: PriceLine[] = [];
  if (stop) chartLines.push({ price: stop, color: "var(--color-loss)", label: "Stop", style: "dashed" });
  if (target) chartLines.push({ price: target, color: "var(--color-profit)", label: "Target", style: "dashed" });
  const pivotPrice = c.pivotPrice ? parseFloat(c.pivotPrice) : null;
  if (pivotPrice) chartLines.push({ price: pivotPrice, color: "var(--accent)", label: "Pivot", style: "dotted" });

  const hasSetup = c.setupType && c.setupType !== "NONE";
  const hasTradeGeometry = c.entryZone || c.stopArea || c.targetArea;
  const hasAgentData = hasSetup || c.setupReasoning || c.trendStatus;

  const sepaData = c.sepaPassCount != null ? {
    criteria: [
      { id: 1, label: "Price > 150 SMA", passes: true, actual: "", threshold: "" },
      { id: 2, label: "Price > 200 SMA", passes: true, actual: "", threshold: "" },
      { id: 3, label: "150 SMA > 200 SMA", passes: true, actual: "", threshold: "" },
      { id: 4, label: "200 SMA trending up", passes: c.sepaPassCount >= 4, actual: "", threshold: "" },
      { id: 5, label: "50 SMA > 150 & 200", passes: c.sepaPassCount >= 5, actual: "", threshold: "" },
      { id: 6, label: "Price > 50 SMA", passes: c.sepaPassCount >= 6, actual: "", threshold: "" },
      { id: 7, label: "≥ 25% above 52w low", passes: c.sepaPassCount >= 7, actual: "", threshold: "" },
      { id: 8, label: "Within 25% of 52w high", passes: c.sepaPassCount >= 8, actual: "", threshold: "" },
    ].map((item, i) => ({ ...item, passes: i < c.sepaPassCount! })),
    passCount: c.sepaPassCount,
    totalCount: 8,
  } : null;

  return (
    <>
      {/* Light backdrop — doesn't blank the content, just dims slightly */}
      <div className="fixed inset-0 z-40 bg-background/30" onClick={onClose} />
      {/* Wide panel with glass effect */}
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-y-auto border-l border-border bg-card/98 shadow-[-8px_0_30px_rgba(0,0,0,0.15)] backdrop-blur-md animate-fade-up" style={{ animationDuration: "200ms" }}>

        {/* ── Header: Symbol + Score side by side ────── */}
        <div className="sticky top-0 z-10 bg-card/95 backdrop-blur-sm">
          <div className="p-4 pb-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                {/* Score circle */}
                <div className={cn(
                  "relative flex items-center justify-center h-14 w-14 rounded-2xl shrink-0",
                  c.score >= 80 ? "bg-profit/10 ring-1 ring-profit/30" :
                  c.score >= 60 ? "bg-regime-moderate/10 ring-1 ring-regime-moderate/30" :
                  c.score >= 50 ? "bg-accent/10 ring-1 ring-accent/20" :
                  "bg-muted ring-1 ring-border"
                )}>
                  <span className={cn("text-xl font-bold tabular-nums", scoreColor(c.score))}>
                    {c.score}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold tracking-tight">{c.symbol}</h2>
                    {hasSetup && (
                      <span className={cn("rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase", setupBadgeColor(c.setupType))}>
                        {c.setupType}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {c.companyName && <span className="text-xs text-muted-foreground">{c.companyName}</span>}
                    {c.actionQueue && c.actionQueue !== "DAMAGED" && (
                      <span className={cn("rounded border px-1.5 py-0 text-[9px] font-semibold", queueBadgeStyle(c.actionQueue))}>
                        {c.actionQueue === "ACTIONABLE" ? "ACTIONABLE NOW" :
                         c.actionQueue === "SETTING_UP" ? "SETTING UP" :
                         c.actionQueue === "EARLY_STAGE" ? "EARLY STAGE" : c.actionQueue.replace("_", " ")}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:bg-muted transition-colors -mt-1 -mr-1">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick stats strip */}
            <div className="flex items-center gap-3 mt-3 text-xs">
              {price != null && (
                <span className="font-bold tabular-nums">{formatCurrency(price)}</span>
              )}
              {c.relativeStrength != null && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  RS <span className={cn("font-semibold", c.relativeStrength >= 70 ? "text-profit" : "")}>{c.relativeStrength}</span>
                </span>
              )}
              {c.sector && (
                <span className="text-muted-foreground">{c.sector}</span>
              )}
              {c.baseScore != null && (
                <span className="text-muted-foreground">Base {c.baseScore}/55</span>
              )}
              {sepaData && (
                <span className={cn("font-semibold", sepaData.passCount >= 7 ? "text-profit" : sepaData.passCount >= 5 ? "text-regime-moderate" : "text-loss")}>
                  SEPA {sepaData.passCount}/8
                </span>
              )}
            </div>
          </div>
          <div className="h-px bg-border" />
        </div>

        <div className="p-4 space-y-4">

          {/* ── Chart (hero element) ──────────────────── */}
          {candles.length > 0 && (
            <div className="rounded-xl border border-border overflow-hidden">
              <PriceChart data={candles} lines={chartLines} height={260} showVolume />
            </div>
          )}
          {chartLoading && <div className="h-[260px] rounded-xl animate-shimmer bg-muted/30" />}

          {/* ── SEPA Checklist (compact) ──────────────── */}
          {sepaData && (
            <SepaChecklist criteria={sepaData.criteria} passCount={sepaData.passCount} totalCount={sepaData.totalCount} />
          )}

          {/* ── Trade Geometry (only if agent provided levels) ── */}
          {hasTradeGeometry && (
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="px-3 py-2 border-b border-border/50 bg-muted/20">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Trade Geometry</span>
              </div>
              <div className="px-4 py-3 space-y-0">
                {c.targetArea && (
                  <div className="flex items-center justify-between py-1.5">
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 w-2.5 rounded-full bg-profit/20 ring-2 ring-profit/40" />
                      <span className="text-xs font-medium text-profit">Target</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-profit tabular-nums">{c.targetArea}</span>
                      {gainPct && <span className="ml-2 text-[10px] text-profit/70">+{gainPct}%</span>}
                    </div>
                  </div>
                )}
                {c.targetArea && c.entryZone && <div className="ml-[4px] h-3 border-l-2 border-dashed border-profit/20" />}
                {c.entryZone && (
                  <div className="flex items-center justify-between py-1.5 bg-accent/[0.04] -mx-4 px-4 border-y border-accent/10">
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 w-2.5 rounded-full bg-accent/20 ring-2 ring-accent/40" />
                      <span className="text-xs font-bold text-accent">Entry</span>
                    </div>
                    <span className="text-sm font-bold tabular-nums">{c.entryZone}</span>
                  </div>
                )}
                {c.entryZone && c.stopArea && <div className="ml-[4px] h-3 border-l-2 border-dashed border-loss/20" />}
                {c.stopArea && (
                  <div className="flex items-center justify-between py-1.5">
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 w-2.5 rounded-full bg-loss/20 ring-2 ring-loss/40" />
                      <span className="text-xs font-medium text-loss">Stop</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-loss tabular-nums">{c.stopArea}</span>
                      {riskPct && <span className="ml-2 text-[10px] text-loss/70">-{riskPct}%</span>}
                    </div>
                  </div>
                )}
              </div>
              {rr != null && (
                <div className="flex items-center justify-between border-t border-border px-4 py-2.5 bg-muted/20">
                  <span className="text-xs text-muted-foreground">R : R</span>
                  <span className={cn("text-base font-bold tabular-nums", rr >= 3 ? "text-profit text-glow-profit" : rr >= 2 ? "text-foreground" : "text-regime-cautious")}>
                    {rr.toFixed(1)} : 1
                  </span>
                </div>
              )}
            </div>
          )}

          {/* ── Key Metrics (compact 3-col grid) ──────── */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-border p-2.5">
              <span className="text-[9px] font-medium uppercase text-muted-foreground">Volume</span>
              <p className={cn("text-xs font-bold mt-0.5",
                c.volumeSignal === "ACCUMULATION" ? "text-profit" : c.volumeSignal === "DISTRIBUTION" ? "text-loss" : ""
              )}>{c.volumeSignal?.replace(/_/g, " ") ?? "–"}</p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <span className="text-[9px] font-medium uppercase text-muted-foreground">Earnings</span>
              <p className={cn("text-xs font-bold mt-0.5",
                c.earningsDays != null && c.earningsDays <= 5 ? "text-loss" : c.earningsDays != null && c.earningsDays <= 14 ? "text-regime-cautious" : ""
              )}>{c.earningsDays != null ? `${c.earningsDays} days` : "–"}</p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <span className="text-[9px] font-medium uppercase text-muted-foreground">Rel Strength</span>
              <p className={cn("text-xs font-bold mt-0.5",
                c.relativeStrength != null && c.relativeStrength >= 70 ? "text-profit" : ""
              )}>{c.relativeStrength ?? "–"}</p>
            </div>
          </div>

          {/* ── AI Assessment / Trend ─────────────────── */}
          {(c.setupReasoning || c.trendStatus) && (
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="px-3 py-2 border-b border-border/50 bg-muted/20 flex items-center gap-2">
                <Brain className="h-3.5 w-3.5 text-accent" />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {c.setupReasoning ? "AI Assessment" : "Trend"}
                </span>
              </div>
              <div className="p-3">
                <p className="text-xs leading-relaxed text-foreground/80">
                  {c.setupReasoning || c.trendStatus}
                </p>
              </div>
            </div>
          )}

          {/* ── Risk Note ─────────────────────────────── */}
          {c.riskNote && (
            <div className="rounded-xl border border-regime-cautious/30 bg-regime-cautious/[0.04] p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <Shield className="h-3 w-3 text-regime-cautious" />
                <span className="text-[10px] font-semibold uppercase text-regime-cautious">Risk</span>
              </div>
              <p className="text-xs leading-relaxed text-regime-cautious/90">{c.riskNote}</p>
            </div>
          )}

          {/* ── No agent data message ─────────────────── */}
          {!hasAgentData && (
            <div className="rounded-xl border border-accent/20 bg-accent/[0.04] p-4 text-center">
              <Microscope className="h-5 w-5 text-accent mx-auto mb-2" />
              <p className="text-xs font-medium text-foreground">AI enrichment not yet run</p>
              <p className="text-[10px] text-muted-foreground mt-1">
                Score is based on deterministic SEPA + technical analysis. Run Deep Analysis for setup classification, entry/exit levels, and catalyst assessment.
              </p>
            </div>
          )}

          {/* ── Actions (sticky bottom) ───────────────── */}
          <div className="space-y-2 pt-1 pb-2">
            <button onClick={() => onAnalyze(c.symbol)} disabled={isAnalyzing} className={cn(
              "flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all tap-scale",
              isAnalyzing ? "bg-muted text-muted-foreground cursor-not-allowed" : "bg-accent text-accent-foreground hover:bg-accent/90 shadow-sm glow-accent"
            )}>
              {isAnalyzing
                ? <><Loader2 className="h-4 w-4 animate-spin" /> Running Deep Analysis…</>
                : <><Microscope className="h-4 w-4" /> {hasAgentData ? "Re-run Deep Analysis" : "Run Deep Analysis"}</>
              }
            </button>
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/chat?prompt=${encodeURIComponent(`Draft a trade plan for ${c.symbol}${c.entryZone ? ` — entry: ${c.entryZone}, stop: ${c.stopArea ?? "?"}, target: ${c.targetArea ?? "?"}` : ""}`)}`}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/60 tap-scale">
                <FileText className="h-3.5 w-3.5" /> Draft Plan
              </Link>
              <Link href="/watchlist"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/60 tap-scale">
                <Eye className="h-3.5 w-3.5" /> Watch
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function MetricTile({ icon, label, value, valueClassName }: { icon: React.ReactNode; label: string; value: string; valueClassName?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-1.5">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        <span className="text-[10px] font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className={cn("text-sm font-bold truncate", valueClassName)}>{value}</p>
    </div>
  );
}

/* ── Status Banner ──────────────────────────────────────── */

function ScanStatusBanner({ scan }: { scan: NonNullable<ReturnType<typeof useDiscovery>["scan"]> }) {
  if (scan.status === "NO_TRADE") {
    const reason = scan.noTradeReason ?? "No valid setups found.";
    const isMarketClosed = reason.toLowerCase().includes("market is closed") || reason.toLowerCase().includes("market hours");
    const isDataIssue = reason.toLowerCase().includes("insufficient") || reason.toLowerCase().includes("broker") || reason.toLowerCase().includes("price data");

    if (isMarketClosed) {
      return (
        <Card className="border-accent/20 bg-accent/[0.04] px-5 py-4" noHover>
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-accent/10 p-2.5 shrink-0">
              <Clock className="h-5 w-5 text-accent" />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-semibold">Market Closed</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{reason}</p>
              <div className="flex items-center gap-3 pt-1">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
                  <Activity className="h-3 w-3" />
                  Scans work best during market hours when live data is available
                </span>
              </div>
            </div>
          </div>
        </Card>
      );
    }

    if (isDataIssue) {
      return (
        <Card className="border-regime-cautious/20 bg-regime-cautious/[0.04] px-5 py-4" noHover>
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-regime-cautious/10 p-2.5 shrink-0">
              <AlertTriangle className="h-5 w-5 text-regime-cautious" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold">Data Unavailable</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{reason}</p>
            </div>
          </div>
        </Card>
      );
    }

    return (
      <Card className="border-regime-cautious/20 bg-regime-cautious/[0.04] px-5 py-4" noHover>
        <div className="flex items-start gap-4">
          <div className="rounded-xl bg-regime-cautious/10 p-2.5 shrink-0">
            <Ban className="h-5 w-5 text-regime-cautious" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold">No Trade — {formatRelativeTime(scan.startedAt)}</p>
            <p className="text-xs text-muted-foreground leading-relaxed">{reason}</p>
            {scan.universeSize && scan.universeSize > 0 && (
              <p className="text-[10px] text-muted-foreground pt-1">
                Scanned {scan.universeSize} stocks · {scan.qualifiedCount ?? 0} passed pre-filter
                {scan.scanDurationMs ? ` · ${(scan.scanDurationMs / 1000).toFixed(1)}s` : ""}
              </p>
            )}
          </div>
        </div>
      </Card>
    );
  }

  if (scan.status === "FAILED") {
    return (
      <Card className="border-loss/20 bg-loss/[0.04] px-5 py-4" noHover>
        <div className="flex items-start gap-4">
          <div className="rounded-xl bg-loss/10 p-2.5 shrink-0">
            <AlertTriangle className="h-5 w-5 text-loss" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold">Scan Failed</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {scan.noTradeReason ?? "The agent encountered an error during scanning."}
            </p>
          </div>
        </div>
      </Card>
    );
  }
  return null;
}

/* ── Results Table ──────────────────────────────────────── */

function ResultsTable({ candidates, onSelect, selectedId, onAnalyze, analyzingSymbol }: {
  candidates: ScanCandidateRow[];
  onSelect: (c: ScanCandidateRow) => void;
  selectedId: number | null;
  onAnalyze: (symbol: string) => void;
  analyzingSymbol: string | null;
}) {
  return (
    <Card className="overflow-hidden p-0" noHover>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 sticky top-0 backdrop-blur-sm">
              {["#", "Symbol", "Queue", "Setup", "Score", "Price", "Entry", "Stop", "R:R", "Vol", "RS", "Sector", "Actions"].map((h) => (
                <th key={h} className="whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-medium text-muted-foreground">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {candidates.map((c) => {
              const price = c.currentPrice != null ? parseFloat(c.currentPrice) : null;
              const rr = c.rewardToRisk != null ? parseFloat(c.rewardToRisk) : null;
              return (
                <tr key={c.id} onClick={() => onSelect(c)} className={cn(
                  "border-b border-border transition-colors hover:bg-muted/30 cursor-pointer",
                  c.actionQueue === "ACTIONABLE" && "bg-profit/[0.02]",
                  c.actionQueue === "EXTENDED" && "opacity-60",
                  selectedId === c.id && "bg-accent/[0.06] border-accent/20"
                )}>
                  <td className="px-3 py-2.5 text-muted-foreground tabular-nums text-xs">{c.rank}</td>
                  <td className="px-3 py-2.5">
                    <span className="font-bold text-xs">{c.symbol}</span>
                    {c.companyName && <div className="text-[10px] text-muted-foreground truncate max-w-[120px]">{c.companyName}</div>}
                  </td>
                  <td className="px-3 py-2.5">
                    {c.actionQueue && (
                      <span className={cn("rounded-md border px-1.5 py-0.5 text-[9px] font-semibold", queueBadgeStyle(c.actionQueue))}>
                        {c.actionQueue === "ACTIONABLE" ? "NOW" :
                         c.actionQueue === "SETTING_UP" ? "SETUP" :
                         c.actionQueue === "EARLY_STAGE" ? "EARLY" :
                         c.actionQueue === "EXTENDED" ? "LATE" : "DMG"}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-semibold", setupBadgeColor(c.setupType))}>{c.setupType}</span>
                  </td>
                  <td className="px-3 py-2.5"><ScoreBar score={c.score} /></td>
                  <td className="px-3 py-2.5 tabular-nums text-xs">{price != null ? formatCurrency(price) : "–"}</td>
                  <td className="px-3 py-2.5 text-xs">{c.entryZone ?? "–"}</td>
                  <td className="px-3 py-2.5 text-xs text-loss">{c.stopArea ?? "–"}</td>
                  <td className="px-3 py-2.5 tabular-nums text-xs">
                    {rr != null ? <span className={cn("font-medium", rr >= 3 ? "text-profit" : rr >= 2 ? "text-foreground" : "text-regime-cautious")}>{rr.toFixed(1)}:1</span> : "–"}
                  </td>
                  <td className="px-3 py-2.5">{volumeIcon(c.volumeSignal)}</td>
                  <td className="px-3 py-2.5 tabular-nums text-xs">{c.relativeStrength ?? "–"}</td>
                  <td className="max-w-[80px] truncate px-3 py-2.5 text-xs text-muted-foreground">{c.sector ?? "–"}</td>
                  <td className="px-3 py-2.5">
                    <button onClick={(e) => { e.stopPropagation(); onAnalyze(c.symbol); }} disabled={analyzingSymbol === c.symbol}
                      className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-all active:scale-[0.97]",
                        analyzingSymbol === c.symbol ? "bg-muted text-muted-foreground cursor-not-allowed" : "bg-accent/10 text-accent hover:bg-accent/20"
                      )}>
                      {analyzingSymbol === c.symbol ? <><Loader2 className="h-3 w-3 animate-spin" /></> : <><Microscope className="h-3 w-3" /></>}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ── Page ──────────────────────────────────────────────── */

export default function DiscoverPage() {
  const router = useRouter();
  const { candidates, scan, isLoading, error, isScanning, mutate } = useDiscovery();
  const { trigger: triggerScan, isMutating: isTriggeringRaw } = useTriggerScan();
  const { trigger: triggerAnalysis } = useTriggerAnalysis();
  const { regime, isLoading: regimeLoading } = useMarketRegime();

  const [analyzingSymbol, setAnalyzingSymbol] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<ScanCandidateRow | null>(null);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("ALL");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [isCancelling, setIsCancelling] = useState(false);

  // ── Scan lifecycle: triggering → streaming → complete → dismissed ──
  // "triggering" = button clicked, waiting for POST response (show immediate feedback)
  // "streaming"  = POST returned scanId, SSE connected (show live progress)
  // "complete"   = scan finished (show results persistently)
  // "dismissed"  = user clicked Dismiss (hide panel, show DB banner)
  type ScanPhase = "idle" | "triggering" | "streaming" | "complete" | "dismissed";
  const [scanPhase, setScanPhase] = useState<ScanPhase>("idle");
  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const scanStream = useScanStream(activeScanId);
  const showScanPanel = scanPhase === "triggering" || scanPhase === "streaming" || scanPhase === "complete";

  // Reconnect on page refresh if DB shows RUNNING
  useEffect(() => {
    if (scanPhase === "idle" && scan?.status === "RUNNING" && scan.scanId) {
      setActiveScanId(scan.scanId);
      setScanPhase("streaming");
    }
  }, [scanPhase, scan?.status, scan?.scanId]);

  // Transition: streaming → complete when SSE finishes
  useEffect(() => {
    if (scanPhase !== "streaming") return;
    if (!scanStream.isComplete && !scanStream.error) return;
    setScanPhase("complete");
    mutate();
  }, [scanPhase, scanStream.isComplete, scanStream.error, mutate]);

  // Filter candidates by action queue
  const filteredCandidates = useMemo(() => {
    if (queueFilter === "ALL") return candidates;
    return candidates.filter((c) => c.actionQueue === queueFilter);
  }, [candidates, queueFilter]);

  // Queue counts
  const queueCounts = useMemo(() => {
    const counts: Record<QueueFilter, number> = { ALL: candidates.length, ACTIONABLE: 0, SETTING_UP: 0, EARLY_STAGE: 0, EXTENDED: 0, DAMAGED: 0 };
    for (const c of candidates) {
      const q = (c.actionQueue ?? "EARLY_STAGE") as QueueFilter;
      if (q in counts) counts[q]++;
    }
    return counts;
  }, [candidates]);

  async function handleAnalyze(symbol: string) {
    try {
      setAnalyzingSymbol(symbol);
      await triggerAnalysis({ symbol });
      router.push(`/analysis?symbol=${symbol}`);
    } catch { setAnalyzingSymbol(null); }
  }

  async function handleRunScan() {
    setScanError(null);
    setScanPhase("triggering"); // Immediately show feedback
    setActiveScanId(null);
    setCollapsed(false);
    try {
      const result = await triggerScan();
      if (result?.scanId) {
        setActiveScanId(result.scanId);
        setScanPhase("streaming"); // Upgrade to live progress
      } else {
        setScanPhase("idle");
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Scan trigger failed");
      setScanPhase("idle");
    }
  }

  function handleDismissScan() {
    setActiveScanId(null);
    setScanPhase("dismissed");
    setCollapsed(false);
    mutate();
  }

  async function handleStopScan() {
    setIsCancelling(true);
    try {
      const resp = await fetch("/api/discover/scan", { method: "DELETE" });
      if (resp.ok) { setActiveScanId(null); mutate(); }
    } catch {} finally { setIsCancelling(false); }
  }

  const hasCandidates = candidates.length > 0;
  const actionableCount = queueCounts.ACTIONABLE;
  const avgScore = candidates.length > 0 ? Math.round(candidates.reduce((s, c) => s + c.score, 0) / candidates.length) : 0;

  /* ── Loading ─────────────────────────────────────────── */
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div><Skeleton className="h-8 w-40" /><Skeleton className="mt-1 h-4 w-56" /></div>
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
        <div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-24 rounded-xl" /><Skeleton className="h-24 rounded-xl" /><Skeleton className="h-24 rounded-xl" /></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Discovery</h1>
        <EmptyState icon={AlertTriangle} title="Failed to load scan results" description={error.message ?? "An unexpected error occurred."} />
      </div>
    );
  }

  return (
    <div className="flex gap-6">
      {/* Left sidebar — regime + meta (desktop only, only when there's content) */}
      {(regime || hasCandidates) && (
        <aside className="hidden lg:block w-[260px] shrink-0 space-y-4">
          <RegimeSidebar regime={regime} isLoading={regimeLoading} />

          {/* Scan meta */}
          {hasCandidates && (
            <Card className="p-4" noHover>
              <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">Scan Stats</h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between"><span className="text-muted-foreground">Candidates</span><span className="font-bold">{candidates.length}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Actionable</span><span className="font-bold text-profit">{actionableCount}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Avg Score</span><span className="font-bold">{avgScore}</span></div>
                {scan?.universeSize && <div className="flex justify-between"><span className="text-muted-foreground">Universe</span><span className="font-bold">{scan.universeSize}</span></div>}
                {scan?.qualifiedCount != null && <div className="flex justify-between"><span className="text-muted-foreground">Pre-filtered</span><span className="font-bold">{scan.qualifiedCount}</span></div>}
              </div>
            </Card>
          )}
        </aside>
      )}

      {/* Main content */}
      <main className="flex-1 min-w-0 space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">Discovery</h1>
            <p className="text-sm text-muted-foreground">AI-powered market scanning with SEPA pre-filtering</p>
          </div>
          <div className="flex items-center gap-3">
            {scan && scan.status !== "RUNNING" && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {formatRelativeTime(scan.completedAt ?? scan.startedAt)}
              </span>
            )}
            <button
              onClick={handleRunScan}
              disabled={scanPhase === "triggering" || scanPhase === "streaming"}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all shadow-[var(--shadow-sm)]",
                (scanPhase === "triggering" || scanPhase === "streaming")
                  ? "bg-muted text-muted-foreground cursor-not-allowed"
                  : "bg-accent text-accent-foreground hover:shadow-[var(--shadow-md)] hover:brightness-110 active:scale-[0.98]"
              )}
            >
              {scanPhase === "triggering" || scanPhase === "streaming"
                ? <><Loader2 className="h-4 w-4 animate-spin" /> Scanning…</>
                : <><Play className="h-4 w-4" /> Run Scan</>
              }
            </button>
          </div>
        </div>

        {/* ── SCAN STATE: Triggering (immediate feedback) ──── */}
        {scanPhase === "triggering" && (
          <div className="animate-fade-up">
            <div className="relative overflow-hidden rounded-2xl border border-accent/20 bg-gradient-to-br from-accent/[0.06] via-transparent to-profit/[0.03]">
              <div className="absolute inset-0 opacity-[0.03]">
                <div className="absolute top-0 left-0 h-32 w-32 rounded-full bg-accent blur-3xl animate-float-1" />
                <div className="absolute bottom-0 right-0 h-24 w-24 rounded-full bg-profit blur-3xl animate-float-2" />
              </div>
              <div className="relative p-6 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="relative rounded-xl bg-accent/10 p-3">
                    <Radar className="h-7 w-7 text-accent animate-spin" style={{ animationDuration: "2s" }} />
                    <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-profit ring-2 ring-card animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold">Starting Scan…</h2>
                    <p className="text-xs text-muted-foreground mt-1">Checking market regime and building candidate universe</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {["Regime Check", "Build Universe", "Pre-filter", "AI Analysis"].map((step, i) => (
                    <div key={step} className="flex items-center gap-1">
                      {i > 0 && <div className="h-px w-3 bg-border" />}
                      <div className={cn(
                        "rounded-full px-2.5 py-1 text-[10px] font-medium",
                        i === 0 ? "bg-accent/15 text-accent ring-1 ring-accent/30" : "bg-muted/30 text-muted-foreground"
                      )}>
                        {i === 0 && <Loader2 className="h-2.5 w-2.5 animate-spin inline mr-1" />}
                        {step}
                      </div>
                    </div>
                  ))}
                </div>
                <Progress value={5} className="h-1.5" />
              </div>
            </div>
          </div>
        )}

        {/* ── SCAN STATE: Streaming / Complete (persistent card) ── */}
        {(scanPhase === "streaming" || scanPhase === "complete") && (
          <div className="space-y-2">
            {/* Controls bar */}
            {scanPhase === "complete" && (
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setCollapsed(!collapsed)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all"
                >
                  <ChevronRight className={cn("h-3 w-3 transition-transform duration-200", !collapsed && "rotate-90")} />
                  {collapsed ? "Expand" : "Collapse"}
                </button>
                <button
                  onClick={handleDismissScan}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-medium text-muted-foreground hover:text-loss hover:bg-loss/10 transition-all"
                >
                  <X className="h-3 w-3" /> Dismiss
                </button>
              </div>
            )}

            {/* Collapsed summary */}
            {collapsed ? (
              <Card className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-muted/30 transition-all" noHover onClick={() => setCollapsed(false)}>
                <div className="flex items-center gap-3">
                  <Radar className="h-4 w-4 text-profit" />
                  <span className="text-sm font-medium">
                    Scan Result — {scanStream.total} stocks
                    {scanStream.candidates.filter(c => c.result && c.result.score >= 50).length > 0
                      ? ` · ${scanStream.candidates.filter(c => c.result && c.result.score >= 50).length} qualified`
                      : " · No candidates qualified"}
                  </span>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Card>
            ) : (
              <LiveScanProgress
                stream={scanStream}
                isConnected={scanPhase === "streaming"}
                onStop={handleStopScan}
                isCancelling={isCancelling}
                scanResult={scan}
              />
            )}
          </div>
        )}

        {/* ── SCAN ERROR ─────────────────────────────────── */}
        {scanError && (
          <Card className="flex items-center gap-3 border-regime-cautious/30 bg-regime-cautious/[0.06] px-4 py-3" noHover>
            <AlertTriangle className="h-5 w-5 text-regime-cautious shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">Scan Not Available</p>
              <p className="text-xs text-muted-foreground">{scanError}</p>
            </div>
            <button onClick={() => setScanError(null)} className="text-xs text-muted-foreground hover:text-foreground">Dismiss</button>
          </Card>
        )}

        {/* ── PREVIOUS SCAN BANNER (only when no active scan panel) ── */}
        {scan && !showScanPanel && <ScanStatusBanner scan={scan} />}

        {/* ── EMPTY STATE ────────────────────────────────── */}
        {!scan && !showScanPanel && (
          <Card variant="glass">
            <EmptyState
              icon={Radar}
              title="Discover Your Next Trade"
              description="The AI agent scans the US equity universe with SEPA trend template pre-filtering, deterministic scoring, and qualitative AI enrichment. Stocks are grouped by action readiness."
              mood="info"
            />
            <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground px-4 pb-4">
              <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> Auto-scan: 8:15 AM ET</span>
              <span className="flex items-center gap-1"><Shield className="h-3 w-3" /> SEPA 8-point template</span>
              <span className="flex items-center gap-1"><Target className="h-3 w-3" /> Action queue sorting</span>
            </div>
          </Card>
        )}

        {/* Results */}
        {scan && !isScanning && scan.status === "COMPLETED" && hasCandidates && (
          <>
            {/* Hero banner */}
            <ScanHeroBanner
              candidateCount={candidates.length}
              actionableCount={actionableCount}
              topScore={candidates[0]?.score ?? 0}
              topSymbol={candidates[0]?.symbol ?? "–"}
              regime={scan.regime}
              scanTime={formatRelativeTime(scan.completedAt ?? scan.startedAt)}
              triggeredBy={scan.triggeredBy}
              scanDurationMs={scan.scanDurationMs}
            />

            {/* Action queue tabs + view toggle */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <ActionQueueTabs activeFilter={queueFilter} onFilterChange={setQueueFilter} counts={queueCounts} />
              <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
                <button
                  onClick={() => setViewMode("table")}
                  className={cn("rounded-md p-1.5 transition-all", viewMode === "table" ? "bg-accent/10 text-accent" : "text-muted-foreground hover:text-foreground")}
                  title="Table view"
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setViewMode("grid")}
                  className={cn("rounded-md p-1.5 transition-all", viewMode === "grid" ? "bg-accent/10 text-accent" : "text-muted-foreground hover:text-foreground")}
                  title="Chart grid view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Sector concentration strip */}
            <SectorStrip candidates={filteredCandidates} />

            {/* Results: table or mini-chart grid */}
            {viewMode === "table" ? (
              <ResultsTable
                candidates={filteredCandidates}
                onSelect={setSelectedCandidate}
                selectedId={selectedCandidate?.id ?? null}
                onAnalyze={handleAnalyze}
                analyzingSymbol={analyzingSymbol}
              />
            ) : (
              <MiniChartGrid
                candidates={filteredCandidates}
                onSelect={setSelectedCandidate}
                onAnalyze={handleAnalyze}
                analyzingSymbol={analyzingSymbol}
              />
            )}

            {/* Market Health Strip */}
            <MarketHealthStrip regime={regime} />
          </>
        )}

        {/* Candidate Detail Panel */}
        {selectedCandidate && (
          <CandidateDetailPanel
            candidate={selectedCandidate}
            onClose={() => setSelectedCandidate(null)}
            onAnalyze={handleAnalyze}
            isAnalyzing={analyzingSymbol === selectedCandidate.symbol}
          />
        )}
      </main>
    </div>
  );
}
