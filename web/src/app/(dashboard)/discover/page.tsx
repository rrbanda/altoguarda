"use client";

import { useState, useEffect } from "react";
import {
  Radar,
  AlertTriangle,
  Play,
  Loader2,
  TrendingUp,
  Clock,
  ShieldAlert,
  ArrowUpRight,
  BarChart3,
  Target,
  Ban,
  Brain,
  Eye,
  FileText,
  Microscope,
  Square,
  X,
  ChevronRight,
  Shield,
  Calendar,
  Zap,
  Activity,
  DollarSign,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Progress } from "@/components/ui/Progress";
import { Skeleton, TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  useDiscovery,
  useTriggerScan,
  type ScanCandidateRow,
} from "@/lib/hooks/use-discovery";
import { useTriggerAnalysis } from "@/lib/hooks/use-analysis";
import { useScanStream, type ScanCandidate, type StockResult } from "@/lib/hooks/use-scan-stream";
import type { SetupType } from "@/types/trading";

/* ── Helpers ──────────────────────────────────────────────── */

function setupBadgeColor(setup: string): string {
  switch (setup) {
    case "VCP":
      return "bg-accent/10 text-accent";
    case "PULLBACK":
      return "bg-regime-moderate/10 text-regime-moderate";
    case "BREAKOUT":
      return "bg-profit/10 text-profit";
    case "PEAD":
      return "bg-regime-cautious/10 text-regime-cautious";
    case "RS_LEADER":
      return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
    case "CANSLIM":
      return "bg-purple-500/10 text-purple-600 dark:text-purple-400";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function volumeIcon(signal: string | null) {
  switch (signal) {
    case "ACCUMULATION":
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-profit">
          <TrendingUp className="h-3 w-3" /> Accum
        </span>
      );
    case "DISTRIBUTION":
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-loss">
          <TrendingUp className="h-3 w-3 rotate-180" /> Dist
        </span>
      );
    default:
      return (
        <span className="text-xs text-muted-foreground">Neutral</span>
      );
  }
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
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/* ── Score Bar ──────────────────────────────────────────── */

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            score >= 80
              ? "bg-profit"
              : score >= 60
                ? "bg-regime-moderate"
                : score >= 40
                  ? "bg-regime-cautious"
                  : "bg-loss"
          )}
          style={{ width: `${Math.min(score, 100)}%` }}
        />
      </div>
      <span className={cn("text-xs font-bold tabular-nums", scoreColor(score))}>
        {score}
      </span>
    </div>
  );
}

/* ── Candidate Card (mobile) ──────────────────────────────── */

function CandidateCard({ c, onAnalyze, isAnalyzing, onSelect }: { c: ScanCandidateRow; onAnalyze: (symbol: string) => void; isAnalyzing: boolean; onSelect: () => void }) {
  const price = c.currentPrice != null ? parseFloat(c.currentPrice) : null;
  const rr = c.rewardToRisk != null ? parseFloat(c.rewardToRisk) : null;

  return (
    <Card className="p-4 space-y-3 cursor-pointer" onClick={onSelect}>
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold">{c.symbol}</span>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase",
                setupBadgeColor(c.setupType)
              )}
            >
              {c.setupType}
            </span>
          </div>
          {c.companyName && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {c.companyName}
            </p>
          )}
        </div>
        <ScoreBar score={c.score} />
      </div>

      <div className="grid grid-cols-3 gap-3 text-xs">
        <div>
          <span className="text-muted-foreground">Price</span>
          <p className="font-medium tabular-nums">
            {price != null ? formatCurrency(price) : "–"}
          </p>
        </div>
        <div>
          <span className="text-muted-foreground">R:R</span>
          <p className="font-medium tabular-nums">
            {rr != null ? `${rr.toFixed(1)}:1` : "–"}
          </p>
        </div>
        <div>
          <span className="text-muted-foreground">Volume</span>
          {volumeIcon(c.volumeSignal)}
        </div>
      </div>

      {c.entryZone && (
        <div className="flex gap-4 text-[11px]">
          <span className="text-muted-foreground">
            Entry: <span className="text-foreground font-medium">{c.entryZone}</span>
          </span>
          {c.stopArea && (
            <span className="text-muted-foreground">
              Stop: <span className="text-loss font-medium">{c.stopArea}</span>
            </span>
          )}
          {c.targetArea && (
            <span className="text-muted-foreground">
              Target: <span className="text-profit font-medium">{c.targetArea}</span>
            </span>
          )}
        </div>
      )}

      {c.trendStatus && (
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          {c.trendStatus}
        </p>
      )}

      <div className="flex items-center justify-between pt-1 border-t border-border/50">
        <div className="flex items-center gap-2">
          {c.sector && (
            <span className="text-[10px] text-muted-foreground bg-muted/60 rounded px-1.5 py-0.5">
              {c.sector}
            </span>
          )}
          {c.scansMatched && c.scansMatched.length > 1 && (
            <span className="text-[10px] font-medium text-accent bg-accent/10 rounded px-1.5 py-0.5">
              {c.scansMatched.length} scans
            </span>
          )}
        </div>
        {c.relativeStrength != null && (
          <span className="text-[10px] text-muted-foreground">
            RS {c.relativeStrength}
          </span>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 pt-2 border-t border-border/50">
        <button
          onClick={() => onAnalyze(c.symbol)}
          disabled={isAnalyzing}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.98]",
            isAnalyzing
              ? "bg-muted text-muted-foreground cursor-not-allowed"
              : "bg-accent/10 text-accent hover:bg-accent/20"
          )}
        >
          {isAnalyzing ? (
            <><Loader2 className="h-3 w-3 animate-spin" /> Analyzing...</>
          ) : (
            <><Microscope className="h-3 w-3" /> Deep Analyze</>
          )}
        </button>
        <Link
          href="/watchlist"
          className="flex items-center justify-center gap-1.5 rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:bg-muted/80 active:scale-[0.98]"
        >
          <Eye className="h-3 w-3" />
          Watch
        </Link>
      </div>
    </Card>
  );
}

/* ── Live Scan Progress ──────────────────────────────────── */

const TOOL_LABELS: Record<string, { icon: string; label: string }> = {
  get_tv_analysis:     { icon: "📊", label: "TradingView Analysis" },
  get_fundamentals:    { icon: "📈", label: "Fundamentals Check" },
  get_historical_data: { icon: "📉", label: "Historical Price Data" },
  analyze_technicals:  { icon: "🔬", label: "Technical Analysis" },
  detect_macro_regime: { icon: "🌍", label: "Macro Regime Detection" },
  analyze_breadth:     { icon: "📋", label: "Market Breadth" },
};

function formatToolName(tool: string): { icon: string; label: string } {
  const key = tool.replace(/^mcp__momentum_mcp__/, "");
  if (TOOL_LABELS[key]) return TOOL_LABELS[key];
  const label = key.replace(/_/g, " ").replace(/^(get|analyze|detect|fetch) /, "");
  return { icon: "🔧", label: label.charAt(0).toUpperCase() + label.slice(1) };
}

function LiveScanProgress({
  stream,
  isConnected,
  onStop,
  isCancelling,
  onSelectCandidate,
}: {
  stream: ReturnType<typeof import("@/lib/hooks/use-scan-stream").useScanStream>;
  isConnected: boolean;
  onStop: () => void;
  isCancelling: boolean;
  onSelectCandidate: (c: ScanCandidate) => void;
}) {
  const { candidates, currentSymbol, progress, total, lastTool, lastToolLabel, agentText, elapsedSeconds } = stream;
  const pct = total > 0 ? Math.round((progress / total) * 100) : 0;
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  const toolInfo = lastTool ? formatToolName(lastTool) : null;
  const scoredCount = candidates.filter((c) => c.status === "scored" || c.status === "done").length;
  const analyzingCount = candidates.filter((c) => c.status === "analyzing").length;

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
              <div className="relative rounded-xl bg-accent/10 p-2.5">
                <Radar className="h-6 w-6 text-accent animate-spin" style={{ animationDuration: "3s" }} />
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-profit ring-2 ring-card animate-pulse" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  {total > 0 ? (
                    <>
                      Scanning <span className="gradient-text">{total} candidates</span>
                    </>
                  ) : (
                    "Initializing scan…"
                  )}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {total > 0
                    ? "AI agent analyzing each stock with multiple data sources"
                    : "Fetching market movers and building candidate universe"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Timer & live badge */}
              <div className="text-right">
                <span className="text-base font-bold tabular-nums text-muted-foreground">
                  {mins}:{secs.toString().padStart(2, "0")}
                </span>
                {isConnected && (
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-profit animate-pulse" />
                    <span className="text-[10px] text-profit font-semibold tracking-wide">LIVE</span>
                  </div>
                )}
                {!isConnected && total > 0 && (
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <Loader2 className="h-2.5 w-2.5 text-muted-foreground animate-spin" />
                    <span className="text-[10px] text-muted-foreground font-medium">RECONNECTING</span>
                  </div>
                )}
              </div>

              {/* Stop button */}
              <button
                onClick={onStop}
                disabled={isCancelling}
                className="inline-flex items-center gap-1.5 rounded-lg border border-loss/30 bg-loss/10 px-3 py-1.5 text-xs font-medium text-loss transition-all hover:bg-loss/20 hover:border-loss/50 tap-scale disabled:opacity-50"
                title="Stop scan"
              >
                {isCancelling ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Square className="h-3 w-3 fill-current" />
                )}
                Stop
              </button>
            </div>
          </div>

          {/* Stats row */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1">
              <BarChart3 className="h-3.5 w-3.5 text-accent" />
              <span className="text-xs font-semibold tabular-nums">{progress}/{total}</span>
              <span className="text-[10px] text-muted-foreground">analyzed</span>
            </div>
            {scoredCount > 0 && (
              <div className="flex items-center gap-1.5 rounded-lg bg-profit/10 px-2.5 py-1">
                <TrendingUp className="h-3.5 w-3.5 text-profit" />
                <span className="text-xs font-semibold tabular-nums text-profit">{scoredCount}</span>
                <span className="text-[10px] text-profit/70">scored</span>
              </div>
            )}
            {analyzingCount > 0 && (
              <div className="flex items-center gap-1.5 rounded-lg bg-accent/10 px-2.5 py-1">
                <Microscope className="h-3.5 w-3.5 text-accent" />
                <span className="text-xs font-semibold tabular-nums text-accent">{analyzingCount}</span>
                <span className="text-[10px] text-accent/70">in progress</span>
              </div>
            )}
            <div className="ml-auto text-sm font-bold tabular-nums text-accent">
              {pct}%
            </div>
          </div>

          {/* Progress bar */}
          <Progress value={pct} className="h-2" />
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
                  <span className="text-sm font-bold text-foreground">{currentSymbol}</span>
                  {toolInfo && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                      {toolInfo.icon} {toolInfo.label}
                    </span>
                  )}
                </div>
                {lastToolLabel && (
                  <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                    {lastToolLabel}
                  </p>
                )}
              </div>
              <Loader2 className="h-4 w-4 text-accent animate-spin shrink-0" />
            </div>
            {agentText && (
              <div className="rounded-lg bg-muted/40 px-3 py-2">
                <p className="text-[11px] leading-relaxed text-foreground/70 line-clamp-2">
                  {agentText}
                </p>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Stock grid */}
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
              <ScanStockChip
                key={c.symbol}
                candidate={c}
                isCurrent={c.symbol === currentSymbol}
                index={idx + 1}
                onSelect={c.status === "scored" || c.status === "done" ? () => onSelectCandidate(c) : undefined}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ScanStockChip({
  candidate: c,
  isCurrent,
  index,
  onSelect,
}: {
  candidate: ScanCandidate;
  isCurrent: boolean;
  index: number;
  onSelect?: () => void;
}) {
  const isScored = c.status === "scored" || c.status === "done";
  const hasGoodScore = isScored && c.result && c.result.score >= 50;

  return (
    <div
      onClick={onSelect}
      className={cn(
        "relative flex flex-col items-center justify-center rounded-xl border min-h-[64px] px-1 py-2 text-center transition-all duration-300",
        isCurrent && "border-accent/50 bg-accent/10 shadow-md shadow-accent/10 scale-[1.03] z-10",
        isScored && hasGoodScore && !isCurrent && "border-profit/30 bg-profit/[0.06] hover:bg-profit/[0.12] hover:shadow-sm",
        isScored && !hasGoodScore && !isCurrent && "border-border/40 bg-muted/20",
        c.status === "pending" && "border-border/40 bg-muted/20",
        c.status === "analyzing" && !isCurrent && "border-accent/20 bg-accent/[0.04]",
        onSelect && "cursor-pointer"
      )}
    >
      {/* Glow ring for active */}
      {isCurrent && (
        <div className="absolute inset-0 rounded-xl ring-1 ring-accent/40 animate-pulse" />
      )}

      {/* Index number */}
      <span className="absolute top-1 left-1.5 text-[8px] font-medium text-muted-foreground/50 tabular-nums">
        {index}
      </span>

      {/* Symbol */}
      <span
        className={cn(
          "text-xs font-bold leading-tight tracking-wide",
          isCurrent && "text-accent",
          isScored && hasGoodScore && !isCurrent && "text-profit",
          isScored && !hasGoodScore && !isCurrent && "text-foreground/50",
          c.status === "pending" && "text-foreground/60",
          c.status === "analyzing" && !isCurrent && "text-accent/80"
        )}
      >
        {c.symbol}
      </span>

      {/* Status row — fixed height for consistency */}
      <div className="mt-1 flex items-center justify-center h-[16px]">
        {c.status === "analyzing" && (
          <Loader2 className="h-3.5 w-3.5 text-accent animate-spin" />
        )}
        {isScored && c.result && (
          <span className={cn(
            "text-[11px] font-bold tabular-nums",
            c.result.score >= 80 ? "text-profit" :
            c.result.score >= 50 ? "text-regime-moderate" :
            "text-muted-foreground"
          )}>
            {c.result.score}
          </span>
        )}
        {isScored && !c.result && (
          <svg width="14" height="14" viewBox="0 0 14 14">
            <circle cx="7" cy="7" r="6" fill="currentColor" className="text-profit/20" />
            <polyline
              points="4.5,7 6.2,8.8 9.5,5.2"
              fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
              className="text-profit"
            />
          </svg>
        )}
        {c.status === "pending" && c.changePct != null && (
          <span className={cn(
            "text-[11px] font-semibold tabular-nums",
            c.changePct > 0 ? "text-profit" : c.changePct < 0 ? "text-loss" : "text-muted-foreground"
          )}>
            {c.changePct > 0 ? "+" : ""}{c.changePct.toFixed(1)}%
          </span>
        )}
        {c.status === "pending" && c.changePct == null && (
          <span className="text-[10px] text-muted-foreground">—</span>
        )}
      </div>
    </div>
  );
}

/* ── Candidate Detail Panel (Slide-out) ──────────────────── */

function CandidateDetailPanel({
  candidate: c,
  onClose,
  onAnalyze,
  isAnalyzing,
}: {
  candidate: ScanCandidateRow;
  onClose: () => void;
  onAnalyze: (symbol: string) => void;
  isAnalyzing: boolean;
}) {
  const price = c.currentPrice != null ? parseFloat(c.currentPrice) : null;
  const rr = c.rewardToRisk != null ? parseFloat(c.rewardToRisk) : null;
  const stop = c.stopArea ? parseFloat(c.stopArea.replace(/[^0-9.]/g, "")) : null;
  const target = c.targetArea ? parseFloat(c.targetArea.replace(/[^0-9.]/g, "")) : null;
  const riskPct = price && stop ? (((price - stop) / price) * 100).toFixed(1) : null;
  const gainPct = price && target ? (((target - price) / price) * 100).toFixed(1) : null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-background/60 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md overflow-y-auto border-l border-border bg-card shadow-lg animate-fade-up"
        style={{ animationDuration: "200ms" }}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur-sm">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <div className={cn(
                "rounded-xl p-2.5",
                c.score >= 80 ? "bg-profit/10" : c.score >= 60 ? "bg-regime-moderate/10" : "bg-muted"
              )}>
                <Target className={cn(
                  "h-5 w-5",
                  c.score >= 80 ? "text-profit" : c.score >= 60 ? "text-regime-moderate" : "text-muted-foreground"
                )} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold">{c.symbol}</h2>
                  <span className={cn(
                    "rounded-md px-2 py-0.5 text-[10px] font-bold uppercase",
                    setupBadgeColor(c.setupType)
                  )}>
                    {c.setupType}
                  </span>
                </div>
                {c.companyName && (
                  <p className="text-xs text-muted-foreground">{c.companyName}</p>
                )}
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-5">
          {/* Score hero */}
          <div className="rounded-2xl border border-border bg-gradient-to-br from-accent/[0.04] to-transparent p-5">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Composite Score
              </span>
              <span className="text-[10px] text-muted-foreground">
                Rank #{c.rank}
              </span>
            </div>
            <div className="flex items-end gap-3">
              <span className={cn("text-4xl font-bold tabular-nums", scoreColor(c.score))}>
                {c.score}
              </span>
              <span className="text-sm text-muted-foreground mb-1">/100</span>
            </div>
            <Progress
              value={c.score}
              className="mt-3 h-2.5"
              indicatorClassName={cn(
                c.score >= 80 ? "progress-gradient-profit" :
                c.score >= 60 ? "bg-regime-moderate" :
                c.score >= 40 ? "bg-regime-cautious" :
                "progress-gradient-loss"
              )}
            />
            {c.scansMatched && c.scansMatched.length > 1 && (
              <div className="mt-2 flex items-center gap-1.5">
                <Zap className="h-3 w-3 text-accent" />
                <span className="text-[10px] text-accent font-medium">
                  Matched {c.scansMatched.length} scans: {c.scansMatched.join(", ")}
                </span>
              </div>
            )}
          </div>

          {/* Trade Geometry */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <BarChart3 className="h-3.5 w-3.5" />
              Trade Geometry
            </h3>

            <div className="rounded-xl border border-border overflow-hidden">
              {/* Visual price ladder */}
              <div className="relative px-4 py-5 space-y-0">
                {/* Target */}
                {c.targetArea && (
                  <div className="flex items-center justify-between py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-3 w-3 rounded-full bg-profit/20 ring-2 ring-profit/40" />
                      <span className="text-xs font-medium text-profit">Target</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-profit tabular-nums">{c.targetArea}</span>
                      {gainPct && (
                        <span className="ml-2 text-[10px] text-profit/70">+{gainPct}%</span>
                      )}
                    </div>
                  </div>
                )}

                {/* Dashed connector */}
                {c.targetArea && c.entryZone && (
                  <div className="ml-[5px] h-4 border-l-2 border-dashed border-profit/30" />
                )}

                {/* Entry */}
                {c.entryZone && (
                  <div className="flex items-center justify-between py-2 bg-accent/[0.04] -mx-4 px-4 border-y border-accent/10">
                    <div className="flex items-center gap-2">
                      <div className="h-3 w-3 rounded-full bg-accent/20 ring-2 ring-accent/40" />
                      <span className="text-xs font-bold text-accent">Entry Zone</span>
                    </div>
                    <span className="text-sm font-bold tabular-nums">{c.entryZone}</span>
                  </div>
                )}

                {/* Dashed connector */}
                {c.entryZone && c.stopArea && (
                  <div className="ml-[5px] h-4 border-l-2 border-dashed border-loss/30" />
                )}

                {/* Stop */}
                {c.stopArea && (
                  <div className="flex items-center justify-between py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-3 w-3 rounded-full bg-loss/20 ring-2 ring-loss/40" />
                      <span className="text-xs font-medium text-loss">Stop Loss</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-loss tabular-nums">{c.stopArea}</span>
                      {riskPct && (
                        <span className="ml-2 text-[10px] text-loss/70">-{riskPct}%</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* R:R footer */}
              {rr != null && (
                <div className="flex items-center justify-between border-t border-border px-4 py-3 bg-muted/30">
                  <span className="text-xs font-medium text-muted-foreground">Reward : Risk</span>
                  <span className={cn(
                    "text-lg font-bold tabular-nums",
                    rr >= 3 ? "text-profit text-glow-profit" : rr >= 2 ? "text-foreground" : "text-regime-cautious"
                  )}>
                    {rr.toFixed(1)} : 1
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Key Metrics Grid */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Activity className="h-3.5 w-3.5" />
              Key Metrics
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {/* Price */}
              <MetricTile
                icon={<DollarSign className="h-4 w-4" />}
                label="Current Price"
                value={price != null ? formatCurrency(price) : "–"}
              />
              {/* Volume */}
              <MetricTile
                icon={<BarChart3 className="h-4 w-4" />}
                label="Volume Signal"
                value={c.volumeSignal?.replace(/_/g, " ") ?? "–"}
                valueClassName={cn(
                  c.volumeSignal === "ACCUMULATION" ? "text-profit" :
                  c.volumeSignal === "DISTRIBUTION" ? "text-loss" : ""
                )}
              />
              {/* RS */}
              <MetricTile
                icon={<TrendingUp className="h-4 w-4" />}
                label="Relative Strength"
                value={c.relativeStrength != null ? String(c.relativeStrength) : "–"}
                valueClassName={c.relativeStrength != null && c.relativeStrength >= 80 ? "text-profit" : ""}
              />
              {/* Sector */}
              <MetricTile
                icon={<Brain className="h-4 w-4" />}
                label="Sector"
                value={c.sector ?? "–"}
              />
              {/* Earnings */}
              <MetricTile
                icon={<Calendar className="h-4 w-4" />}
                label="Earnings In"
                value={c.earningsDays != null ? `${c.earningsDays} days` : "–"}
                valueClassName={cn(
                  c.earningsDays != null && c.earningsDays <= 5 ? "text-loss" :
                  c.earningsDays != null && c.earningsDays <= 14 ? "text-regime-cautious" : ""
                )}
              />
              {/* Setup type */}
              <MetricTile
                icon={<Zap className="h-4 w-4" />}
                label="Setup"
                value={c.setupType}
              />
            </div>
          </div>

          {/* Trend Assessment */}
          {c.trendStatus && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <TrendingUp className="h-3.5 w-3.5" />
                Trend Assessment
              </h3>
              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <p className="text-sm leading-relaxed text-foreground/80">{c.trendStatus}</p>
              </div>
            </div>
          )}

          {/* Risk Note */}
          {c.riskNote && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Shield className="h-3.5 w-3.5" />
                Risk Note
              </h3>
              <div className="rounded-xl border border-regime-cautious/30 bg-regime-cautious/[0.05] p-4">
                <p className="text-sm leading-relaxed text-regime-cautious">{c.riskNote}</p>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="space-y-2.5 pt-2">
            <button
              onClick={() => onAnalyze(c.symbol)}
              disabled={isAnalyzing}
              className={cn(
                "flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all tap-scale",
                isAnalyzing
                  ? "bg-muted text-muted-foreground cursor-not-allowed"
                  : "bg-accent text-accent-foreground hover:bg-accent/90 shadow-sm glow-accent"
              )}
            >
              {isAnalyzing ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Running Deep Analysis…</>
              ) : (
                <><Microscope className="h-4 w-4" /> Run Deep Analysis</>
              )}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href={`/chat?prompt=${encodeURIComponent(`Draft a trade plan for ${c.symbol} — setup: ${c.setupType}, entry: ${c.entryZone ?? "?"}, stop: ${c.stopArea ?? "?"}, target: ${c.targetArea ?? "?"}`)}`}
                className="flex items-center justify-center gap-2 rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-xs font-semibold text-foreground transition-all hover:bg-muted/60 tap-scale"
              >
                <FileText className="h-3.5 w-3.5" />
                Draft Trade Plan
              </Link>
              <Link
                href="/watchlist"
                className="flex items-center justify-center gap-2 rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-xs font-semibold text-foreground transition-all hover:bg-muted/60 tap-scale"
              >
                <Eye className="h-3.5 w-3.5" />
                Add to Watchlist
              </Link>
            </div>
          </div>

          {/* Data timestamp */}
          {c.dataTimestamp && (
            <p className="text-[10px] text-muted-foreground text-center pt-2">
              Data as of {new Date(c.dataTimestamp).toLocaleString()}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function MetricTile({
  icon,
  label,
  value,
  valueClassName,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  valueClassName?: string;
}) {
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

/* ── Scan Status Banner ──────────────────────────────────── */

function ScanStatusBanner({
  scan,
}: {
  scan: NonNullable<ReturnType<typeof useDiscovery>["scan"]>;
}) {
  if (scan.status === "NO_TRADE") {
    return (
      <Card className="flex items-center gap-3 border-regime-cautious/30 bg-regime-cautious/[0.06] px-4 py-3">
        <Ban className="h-5 w-5 text-regime-cautious shrink-0" />
        <div>
          <p className="text-sm font-medium">No Trade — {formatRelativeTime(scan.startedAt)}</p>
          <p className="text-xs text-muted-foreground">
            {scan.noTradeReason ?? "No valid setups found in the current market conditions."}
          </p>
        </div>
      </Card>
    );
  }

  if (scan.status === "FAILED") {
    return (
      <Card className="flex items-center gap-3 border-loss/30 bg-loss/[0.06] px-4 py-3">
        <AlertTriangle className="h-5 w-5 text-loss shrink-0" />
        <div>
          <p className="text-sm font-medium">Scan failed — {formatRelativeTime(scan.startedAt)}</p>
          <p className="text-xs text-muted-foreground">
            The agent encountered an error during scanning. Try again or check agent status.
          </p>
        </div>
      </Card>
    );
  }

  return null;
}

/* ── Page ──────────────────────────────────────────────────── */

export default function DiscoverPage() {
  const router = useRouter();
  const { candidates, scan, isLoading, error, isScanning, mutate } =
    useDiscovery();
  const { trigger: triggerScan, isMutating: isTriggeringRaw } =
    useTriggerScan();
  const { trigger: triggerAnalysis } = useTriggerAnalysis();
  const [analyzingSymbol, setAnalyzingSymbol] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<ScanCandidateRow | null>(null);
  const scanStream = useScanStream(activeScanId);
  const isTriggering = isTriggeringRaw || isScanning;
  const isStreamingActive = activeScanId !== null && !scanStream.isComplete && !scanStream.error;

  // Reconnect to stream on page refresh: if DB says RUNNING but we have no activeScanId
  useEffect(() => {
    if (isScanning && !activeScanId && scan?.status === "RUNNING" && scan.scanId) {
      setActiveScanId(scan.scanId);
    }
  }, [isScanning, activeScanId, scan?.status, scan?.scanId]);

  // When scan stream completes or errors, refresh the data and clear the stream
  useEffect(() => {
    if (activeScanId && (scanStream.isComplete || scanStream.error)) {
      mutate();
      setActiveScanId(null);
    }
  }, [activeScanId, scanStream.isComplete, scanStream.error, mutate]);

  async function handleAnalyze(symbol: string) {
    try {
      setAnalyzingSymbol(symbol);
      await triggerAnalysis({ symbol });
      router.push(`/analysis?symbol=${symbol}`);
    } catch (err) {
      console.error("Analysis trigger failed:", err);
      setAnalyzingSymbol(null);
    }
  }

  async function handleRunScan() {
    setScanError(null);
    setActiveScanId(null);
    try {
      const result = await triggerScan();
      if (result?.scanId) {
        setActiveScanId(result.scanId);
      }
      mutate();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Scan trigger failed";
      setScanError(msg);
    }
  }

  async function handleStopScan() {
    setIsCancelling(true);
    try {
      const resp = await fetch("/api/discover/scan", { method: "DELETE" });
      if (resp.ok) {
        setActiveScanId(null);
        mutate();
      }
    } catch (err) {
      console.error("Failed to cancel scan:", err);
    } finally {
      setIsCancelling(false);
    }
  }

  /* ── Loading ──────────────────────────────────────────── */

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-8 w-40" />
            <Skeleton className="mt-1 h-4 w-56" />
          </div>
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  {[
                    "#",
                    "Symbol",
                    "Setup",
                    "Score",
                    "Price",
                    "Entry Zone",
                    "R:R",
                    "Volume",
                    "RS",
                    "Sector",
                  ].map((h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <TableRowSkeleton cols={10} />
                <TableRowSkeleton cols={10} />
                <TableRowSkeleton cols={10} />
                <TableRowSkeleton cols={10} />
                <TableRowSkeleton cols={10} />
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  /* ── Error ────────────────────────────────────────────── */

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Discovery</h1>
        <EmptyState
          icon={AlertTriangle}
          title="Failed to load scan results"
          description={
            error.message ?? "An unexpected error occurred. Try again."
          }
        />
      </div>
    );
  }

  /* ── Scanning in progress ──────────────────────────────── */

  const hasCandidates = candidates.length > 0;

  /* ── Summary stats ────────────────────────────────────── */

  const vcpCount = candidates.filter((c) => c.setupType === "VCP").length;
  const pullbackCount = candidates.filter(
    (c) => c.setupType === "PULLBACK"
  ).length;
  const breakoutCount = candidates.filter(
    (c) => c.setupType === "BREAKOUT"
  ).length;
  const otherCount = candidates.length - vcpCount - pullbackCount - breakoutCount;
  const avgScore =
    candidates.length > 0
      ? Math.round(
          candidates.reduce((s, c) => s + c.score, 0) / candidates.length
        )
      : 0;
  const multiScanCount = candidates.filter(
    (c) => c.scansMatched && c.scansMatched.length > 1
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Discovery</h1>
          <p className="text-sm text-muted-foreground">
            AI-powered market scans and setup detection
          </p>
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
            disabled={isTriggering}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all shadow-[var(--shadow-sm)]",
              isTriggering
                ? "bg-muted text-muted-foreground cursor-not-allowed"
                : "bg-accent text-accent-foreground hover:shadow-[var(--shadow-md)] hover:brightness-110 active:scale-[0.98]"
            )}
          >
            {isTriggering ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Scanning…
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run Scan
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live scan progress */}
      {(isScanning || isStreamingActive) && (
        <LiveScanProgress
          stream={scanStream}
          isConnected={isStreamingActive}
          onStop={handleStopScan}
          isCancelling={isCancelling}
          onSelectCandidate={(c) => {
            if (c.result) {
              setSelectedCandidate({
                id: 0,
                scanId: activeScanId ?? "",
                symbol: c.result.symbol ?? c.symbol,
                companyName: c.result.companyName ?? null,
                score: c.result.score,
                rank: 0,
                setupType: c.result.setupType,
                currentPrice: c.result.currentPrice?.toString() ?? null,
                entryZone: c.result.entryZone ?? null,
                stopArea: c.result.stopArea ?? null,
                targetArea: c.result.targetArea ?? null,
                rewardToRisk: c.result.rewardToRisk?.toString() ?? null,
                volumeSignal: c.result.volumeSignal ?? null,
                relativeStrength: c.result.relativeStrength ?? null,
                sector: c.result.sector ?? null,
                earningsDays: c.result.earningsDays ?? null,
                scansMatched: null,
                riskNote: c.result.riskNote ?? null,
                trendStatus: c.result.trendStatus ?? null,
                dataTimestamp: null,
                createdAt: new Date().toISOString(),
              });
            }
          }}
        />
      )}

      {/* Scan error (e.g. market closed, agent unavailable) */}
      {scanError && (
        <Card className="flex items-center gap-3 border-regime-cautious/30 bg-regime-cautious/[0.06] px-4 py-3">
          <AlertTriangle className="h-5 w-5 text-regime-cautious shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium">Scan Not Available</p>
            <p className="text-xs text-muted-foreground">{scanError}</p>
          </div>
          <button
            onClick={() => setScanError(null)}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Dismiss
          </button>
        </Card>
      )}

      {/* Status banners for NO_TRADE / FAILED */}
      {scan && !isScanning && <ScanStatusBanner scan={scan} />}

      {/* Empty state — no scan ever run */}
      {!scan && !isScanning && (
        <Card variant="glass">
          <EmptyState
            icon={Radar}
            title="Ready to discover opportunities"
            description="The AI agent scans the US equity universe daily for VCP consolidations, pullback entries, breakout setups, and momentum leaders — ranked by quality score. Scans run automatically at 8:15 AM ET or on-demand."
            actionLabel="Run First Scan"
            mood="info"
          />
          <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground px-4 pb-4">
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Auto-scan: 8:15 AM ET (market days)
            </span>
            <span className="flex items-center gap-1">
              <Radar className="h-3 w-3" />
              6 strategies: VCP, Pullback, Breakout, PEAD, RS Leaders, CANSLIM
            </span>
          </div>
        </Card>
      )}

      {/* Latest scan hero banner — when we have results */}
      {scan && !isScanning && scan.status === "COMPLETED" && hasCandidates && (
        <Card className="p-4 bg-gradient-to-r from-accent/5 to-transparent border-accent/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-accent/10 p-2.5">
                <Radar className="h-6 w-6 text-accent" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">
                  Latest Scan — {candidates.length} Candidates Found
                </h2>
                <p className="text-xs text-muted-foreground">
                  {scan.regime && `Regime: ${scan.regime.replace(/_/g, " ")} · `}
                  Scanned {formatRelativeTime(scan.completedAt ?? scan.startedAt)}
                  {scan.triggeredBy && ` · Triggered by ${scan.triggeredBy}`}
                </p>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-4 text-xs text-muted-foreground">
              <span>Top score: <strong className="text-profit">{candidates[0]?.score ?? "–"}</strong></span>
              <span>Top: <strong className="text-foreground">{candidates[0]?.symbol ?? "–"}</strong></span>
            </div>
          </div>
        </Card>
      )}

      {/* Summary cards */}
      {hasCandidates && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="flex items-center gap-3 p-4">
              <div className="rounded-lg bg-accent/10 p-2">
                <Target className="h-5 w-5 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {candidates.length}
                </p>
                <p className="text-xs text-muted-foreground">Candidates</p>
              </div>
            </Card>
            <Card className="flex items-center gap-3 p-4">
              <div className="rounded-lg bg-profit/10 p-2">
                <BarChart3 className="h-5 w-5 text-profit" />
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums">{avgScore}</p>
                <p className="text-xs text-muted-foreground">Avg Score</p>
              </div>
            </Card>
            <Card className="flex items-center gap-3 p-4">
              <div className="rounded-lg bg-regime-moderate/10 p-2">
                <ArrowUpRight className="h-5 w-5 text-regime-moderate" />
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {multiScanCount}
                </p>
                <p className="text-xs text-muted-foreground">Multi-scan</p>
              </div>
            </Card>
            <Card className="flex items-center gap-3 p-4">
              <div className="rounded-lg bg-muted p-2">
                <ShieldAlert className="h-5 w-5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium">
                  {scan?.regime ?? "Unknown"}
                </p>
                <p className="text-xs text-muted-foreground">Regime</p>
              </div>
            </Card>
          </div>

          {/* Setup type breakdown */}
          <div className="flex flex-wrap gap-2">
            {vcpCount > 0 && (
              <span className={cn("rounded-lg px-3 py-1 text-xs font-medium", setupBadgeColor("VCP"))}>
                VCP ({vcpCount})
              </span>
            )}
            {pullbackCount > 0 && (
              <span className={cn("rounded-lg px-3 py-1 text-xs font-medium", setupBadgeColor("PULLBACK"))}>
                Pullback ({pullbackCount})
              </span>
            )}
            {breakoutCount > 0 && (
              <span className={cn("rounded-lg px-3 py-1 text-xs font-medium", setupBadgeColor("BREAKOUT"))}>
                Breakout ({breakoutCount})
              </span>
            )}
            {otherCount > 0 && (
              <span className="rounded-lg bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                Other ({otherCount})
              </span>
            )}
          </div>

          {/* Mobile: card grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:hidden">
            {candidates.map((c) => (
              <CandidateCard
                key={c.id}
                c={c}
                onAnalyze={handleAnalyze}
                onSelect={() => setSelectedCandidate(c)}
                isAnalyzing={analyzingSymbol === c.symbol}
              />
            ))}
          </div>

          {/* Desktop: table */}
          <Card className="hidden overflow-hidden p-0 lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    {[
                      "#",
                      "Symbol",
                      "Setup",
                      "Score",
                      "Price",
                      "Entry Zone",
                      "Stop",
                      "Target",
                      "R:R",
                      "Volume",
                      "RS",
                      "Sector",
                      "Earnings",
                      "Actions",
                    ].map((h) => (
                      <th
                        key={h}
                        className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted-foreground"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {candidates.map((c) => {
                    const price =
                      c.currentPrice != null
                        ? parseFloat(c.currentPrice)
                        : null;
                    const rr =
                      c.rewardToRisk != null
                        ? parseFloat(c.rewardToRisk)
                        : null;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCandidate(c)}
                        className={cn(
                          "border-b border-border transition-colors hover:bg-muted/30 cursor-pointer",
                          c.score >= 80 && "bg-profit/[0.03]",
                          selectedCandidate?.id === c.id && "bg-accent/[0.06] border-accent/20"
                        )}
                      >
                        {/* Rank */}
                        <td className="px-4 py-3 text-muted-foreground tabular-nums">
                          {c.rank}
                        </td>

                        {/* Symbol */}
                        <td className="px-4 py-3">
                          <span className="font-bold">{c.symbol}</span>
                          {c.companyName && (
                            <div className="text-xs text-muted-foreground truncate max-w-[140px]">
                              {c.companyName}
                            </div>
                          )}
                        </td>

                        {/* Setup */}
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "rounded-md px-2 py-0.5 text-xs font-semibold",
                              setupBadgeColor(c.setupType)
                            )}
                          >
                            {c.setupType}
                          </span>
                          {c.scansMatched && c.scansMatched.length > 1 && (
                            <span className="ml-1 text-[10px] text-accent font-medium">
                              ×{c.scansMatched.length}
                            </span>
                          )}
                        </td>

                        {/* Score */}
                        <td className="px-4 py-3">
                          <ScoreBar score={c.score} />
                        </td>

                        {/* Price */}
                        <td className="px-4 py-3 tabular-nums">
                          {price != null ? formatCurrency(price) : "–"}
                        </td>

                        {/* Entry Zone */}
                        <td className="px-4 py-3 text-xs">
                          {c.entryZone ?? "–"}
                        </td>

                        {/* Stop */}
                        <td className="px-4 py-3 text-xs text-loss">
                          {c.stopArea ?? "–"}
                        </td>

                        {/* Target */}
                        <td className="px-4 py-3 text-xs text-profit">
                          {c.targetArea ?? "–"}
                        </td>

                        {/* R:R */}
                        <td className="px-4 py-3 tabular-nums">
                          {rr != null ? (
                            <span
                              className={cn(
                                "font-medium",
                                rr >= 3
                                  ? "text-profit"
                                  : rr >= 2
                                    ? "text-foreground"
                                    : "text-regime-cautious"
                              )}
                            >
                              {rr.toFixed(1)}:1
                            </span>
                          ) : (
                            "–"
                          )}
                        </td>

                        {/* Volume Signal */}
                        <td className="px-4 py-3">
                          {volumeIcon(c.volumeSignal)}
                        </td>

                        {/* RS */}
                        <td className="px-4 py-3 tabular-nums text-xs">
                          {c.relativeStrength ?? "–"}
                        </td>

                        {/* Sector */}
                        <td className="max-w-[100px] truncate px-4 py-3 text-xs text-muted-foreground">
                          {c.sector ?? "–"}
                        </td>

                        {/* Earnings */}
                        <td className="px-4 py-3 text-xs">
                          {c.earningsDays != null ? (
                            <span
                              className={cn(
                                c.earningsDays <= 5
                                  ? "text-loss font-medium"
                                  : c.earningsDays <= 14
                                    ? "text-regime-cautious"
                                    : "text-muted-foreground"
                              )}
                            >
                              {c.earningsDays}d
                            </span>
                          ) : (
                            "–"
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleAnalyze(c.symbol)}
                              disabled={analyzingSymbol === c.symbol}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-all active:scale-[0.97]",
                                analyzingSymbol === c.symbol
                                  ? "bg-muted text-muted-foreground cursor-not-allowed"
                                  : "bg-accent/10 text-accent hover:bg-accent/20"
                              )}
                              title="Run multi-perspective analysis"
                            >
                              {analyzingSymbol === c.symbol ? (
                                <><Loader2 className="h-3 w-3 animate-spin" /> Analyzing...</>
                              ) : (
                                <><Microscope className="h-3 w-3" /> Analyze</>
                              )}
                            </button>
                            <Link
                              href={`/chat?prompt=${encodeURIComponent(`Draft a trade plan for ${c.symbol}`)}`}
                              className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground transition-all hover:bg-muted/80 active:scale-[0.97]"
                              title="Draft trade plan"
                            >
                              <FileText className="h-3 w-3" />
                              Plan
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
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
    </div>
  );
}
