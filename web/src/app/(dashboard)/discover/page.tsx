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
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton, TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  useDiscovery,
  useTriggerScan,
  type ScanCandidateRow,
} from "@/lib/hooks/use-discovery";
import { useTriggerAnalysis } from "@/lib/hooks/use-analysis";
import { useScanStream, type ScanCandidate } from "@/lib/hooks/use-scan-stream";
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

function CandidateCard({ c, onAnalyze, isAnalyzing }: { c: ScanCandidateRow; onAnalyze: (symbol: string) => void; isAnalyzing: boolean }) {
  const price = c.currentPrice != null ? parseFloat(c.currentPrice) : null;
  const rr = c.rewardToRisk != null ? parseFloat(c.rewardToRisk) : null;

  return (
    <Card className="p-4 space-y-3">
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

function formatToolName(tool: string): string {
  return tool
    .replace(/^mcp__momentum_mcp__/, "")
    .replace(/_/g, " ")
    .replace(/^(get|analyze|detect|fetch) /, "");
}

function LiveScanProgress({
  stream,
  isConnected,
  onStop,
  isCancelling,
}: {
  stream: ReturnType<typeof import("@/lib/hooks/use-scan-stream").useScanStream>;
  isConnected: boolean;
  onStop: () => void;
  isCancelling: boolean;
}) {
  const { candidates, currentSymbol, progress, total, lastTool, lastToolLabel, agentText, elapsedSeconds } = stream;
  const pct = total > 0 ? Math.round((progress / total) * 100) : 0;
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;

  return (
    <Card className="border-accent/30 bg-accent/[0.04] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Loader2 className="h-5 w-5 text-accent animate-spin" />
            <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-profit animate-pulse" />
          </div>
          <div>
            <p className="text-sm font-semibold">
              {total > 0 ? `Scanning ${total} candidates` : "Starting scan…"}
              {currentSymbol && (
                <span className="text-accent ml-1.5">· {currentSymbol}</span>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {total > 0
                ? `${progress}/${total} analyzed · ${mins}:${secs.toString().padStart(2, "0")} elapsed`
                : "Connecting to agent…"}
              {!isConnected && total > 0 && " · reconnecting…"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold tabular-nums text-accent">{pct}%</span>
          <button
            onClick={onStop}
            disabled={isCancelling}
            className="flex items-center gap-1 rounded-md border border-loss/30 bg-loss/10 px-2 py-1 text-xs font-medium text-loss hover:bg-loss/20 transition-colors disabled:opacity-50"
            title="Stop scan"
          >
            {isCancelling ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Square className="h-3 w-3 fill-current" />
            )}
            Stop
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mx-4 mb-3 h-1.5 rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-accent transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Current tool call */}
      {(lastTool || agentText) && (
        <div className="mx-4 mb-3 rounded-lg bg-muted/50 px-3 py-2">
          {lastTool && (
            <p className="text-xs font-medium text-accent truncate">
              🔧 {formatToolName(lastTool)}
              {lastToolLabel && (
                <span className="text-muted-foreground ml-1">· {lastToolLabel}</span>
              )}
            </p>
          )}
          {agentText && (
            <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
              {agentText}
            </p>
          )}
        </div>
      )}

      {/* Per-stock grid */}
      {candidates.length > 0 && (
        <div className="px-4 pb-4">
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
            {candidates.map((c) => (
              <ScanStockChip key={c.symbol} candidate={c} isCurrent={c.symbol === currentSymbol} />
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

function ScanStockChip({
  candidate: c,
  isCurrent,
}: {
  candidate: ScanCandidate;
  isCurrent: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-md px-1.5 py-1 text-center transition-all",
        isCurrent && "bg-accent/15 ring-1 ring-accent/40 scale-105",
        c.status === "done" && "bg-profit/10",
        c.status === "pending" && "bg-muted/50 opacity-60",
        c.status === "analyzing" && !isCurrent && "bg-accent/10"
      )}
    >
      <span
        className={cn(
          "text-[10px] font-bold leading-tight",
          isCurrent && "text-accent",
          c.status === "done" && "text-profit",
          c.status === "pending" && "text-muted-foreground"
        )}
      >
        {c.symbol}
      </span>
      {c.status === "analyzing" && (
        <Loader2 className="h-2.5 w-2.5 text-accent animate-spin mt-0.5" />
      )}
      {c.status === "done" && (
        <span className="text-[8px] text-profit mt-0.5">✓</span>
      )}
      {c.status === "pending" && c.changePct != null && (
        <span className={cn(
          "text-[8px] mt-0.5",
          c.changePct > 0 ? "text-profit" : c.changePct < 0 ? "text-loss" : "text-muted-foreground"
        )}>
          {c.changePct > 0 ? "+" : ""}{c.changePct.toFixed(1)}%
        </span>
      )}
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
                        className={cn(
                          "border-b border-border transition-colors hover:bg-muted/30",
                          c.score >= 80 && "bg-profit/[0.03]"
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
    </div>
  );
}
