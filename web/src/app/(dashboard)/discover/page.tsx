"use client";

import { useState, useCallback } from "react";
import {
  Radar, Loader2, RefreshCw, Plus, Search,
  Microscope, FileText, Eye, X, ChevronDown, ChevronUp,
  BarChart3, Shield, Brain, Calendar, TrendingUp,
  DollarSign, Zap, Target, Bell,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Progress } from "@/components/ui/Progress";
import { EmptyState } from "@/components/ui/EmptyState";
import { PriceChart, type PriceLine } from "@/components/ui/PriceChart";
import { useMarketRegime } from "@/lib/hooks/use-market-regime";
import { useChartData } from "@/lib/hooks/use-chart-data";
import { useTriggerAnalysis } from "@/lib/hooks/use-analysis";
import {
  useDiscoverPipeline,
  usePromoteCandidate,
  useDemoteCandidate,
  useRejectCandidate,
  type DiscoverCandidate,
} from "@/lib/hooks/use-discover-pipeline";
import { MarketContextBar } from "@/components/discovery/MarketContextBar";
import { SepaChecklist } from "@/components/discovery/SepaChecklist";
import { PipelineColumn } from "@/components/discovery/PipelineColumn";

/* ── Helpers ──────────────────────────────────────────────── */

function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-foreground";
  if (score >= 50) return "text-regime-moderate";
  return "text-muted-foreground";
}

function daysAgo(dateStr: string): string {
  const d = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  if (d === 0) return "today";
  if (d === 1) return "1 day";
  return `${d} days`;
}

/* ── Detail Panel ────────────────────────────────────────── */

function CandidateDetail({ candidate: c, onClose }: {
  candidate: DiscoverCandidate;
  onClose: () => void;
}) {
  const { candles, isLoading: chartLoading } = useChartData(c.symbol);
  const router = useRouter();
  const { trigger: triggerAnalysis } = useTriggerAnalysis();
  const [analyzing, setAnalyzing] = useState(false);

  const price = c.currentPrice ? parseFloat(c.currentPrice) : null;
  const rr = c.planRewardRisk ? parseFloat(c.planRewardRisk) : null;
  const hasPlan = c.planEntry && c.planStop && c.planTarget;

  // Chart price lines from trade plan
  const chartLines: PriceLine[] = [];
  if (c.planStop) {
    const v = parseFloat(c.planStop.replace(/[^0-9.]/g, ""));
    if (v) chartLines.push({ price: v, color: "var(--color-loss)", label: "Stop", style: "dashed" });
  }
  if (c.planTarget) {
    const v = parseFloat(c.planTarget.replace(/[^0-9.]/g, ""));
    if (v) chartLines.push({ price: v, color: "var(--color-profit)", label: "Target", style: "dashed" });
  }
  if (c.pivotPrice) {
    chartLines.push({ price: parseFloat(c.pivotPrice), color: "var(--accent)", label: "Pivot", style: "dotted" });
  }

  const sepaData = c.sepaPassCount != null ? {
    criteria: c.sepaDetails ? JSON.parse(c.sepaDetails) : Array.from({ length: 8 }, (_, i) => ({
      id: i + 1,
      label: ["Price > 150 SMA", "Price > 200 SMA", "150 > 200 SMA", "200 SMA up", "50 > 150 & 200", "Price > 50 SMA", "≥25% above 52w low", "Within 25% of 52w high"][i],
      passes: i < c.sepaPassCount!,
      actual: "",
      threshold: "",
    })),
    passCount: c.sepaPassCount,
    totalCount: 8,
  } : null;

  // Score history for sparkline
  let scoreHistory: number[] = [];
  if (c.scoreHistory) {
    try {
      scoreHistory = (JSON.parse(c.scoreHistory) as Array<{ score: number }>).map(h => h.score);
    } catch {}
  }

  async function handleAnalyze() {
    setAnalyzing(true);
    try {
      await triggerAnalysis({ symbol: c.symbol });
      router.push(`/analysis?symbol=${c.symbol}`);
    } catch { setAnalyzing(false); }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-background/30" onClick={onClose} />
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-y-auto border-l border-border bg-card/98 shadow-[-8px_0_30px_rgba(0,0,0,0.15)] backdrop-blur-md animate-fade-up" style={{ animationDuration: "200ms" }}>

        {/* Header */}
        <div className="sticky top-0 z-10 bg-card/95 backdrop-blur-sm">
          <div className="p-4 pb-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "flex items-center justify-center h-12 w-12 rounded-xl shrink-0",
                  c.score >= 80 ? "bg-profit/10 ring-1 ring-profit/30" :
                  c.score >= 60 ? "bg-accent/10 ring-1 ring-accent/20" :
                  "bg-muted ring-1 ring-border"
                )}>
                  <span className={cn("text-lg font-bold tabular-nums", scoreColor(c.score))}>{c.score}</span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold tracking-tight">{c.symbol}</h2>
                    {c.setupType && c.setupType !== "NONE" && (
                      <span className="rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase bg-accent/10 text-accent">{c.setupType}</span>
                    )}
                    <span className="rounded border px-1.5 py-0 text-[9px] font-medium border-border text-muted-foreground">
                      {c.stage.replace("_", " ")}
                    </span>
                  </div>
                  {c.companyName && <p className="text-xs text-muted-foreground mt-0.5">{c.companyName}</p>}
                </div>
              </div>
              <button onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:bg-muted transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick stats */}
            <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
              {price != null && <span className="font-bold text-foreground tabular-nums">{formatCurrency(price)}</span>}
              {c.relativeStrength != null && <span>RS <span className={cn("font-semibold", c.relativeStrength >= 70 ? "text-profit" : "")}>{c.relativeStrength}</span></span>}
              {c.sector && <span>{c.sector}</span>}
              {c.baseScore != null && <span>Base {c.baseScore}/55</span>}
              {sepaData && <span className={cn("font-semibold", sepaData.passCount >= 7 ? "text-profit" : "")}>SEPA {sepaData.passCount}/8</span>}
              <span>Added {daysAgo(c.addedAt)}</span>
            </div>
          </div>
          <div className="h-px bg-border" />
        </div>

        <div className="p-4 space-y-4">
          {/* Chart */}
          {candles.length > 0 && (
            <div className="rounded-xl border border-border overflow-hidden">
              <PriceChart data={candles} lines={chartLines} height={260} showVolume />
            </div>
          )}
          {chartLoading && <div className="h-[260px] rounded-xl animate-shimmer bg-muted/30" />}

          {/* Agent explanation */}
          {c.explanation && (
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="px-3 py-2 border-b border-border/50 bg-muted/20 flex items-center gap-2">
                <Brain className="h-3.5 w-3.5 text-accent" />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">AI Analysis</span>
              </div>
              <div className="p-3">
                <p className="text-xs leading-relaxed text-foreground/80">{c.explanation}</p>
              </div>
            </div>
          )}

          {/* SEPA */}
          {sepaData && (
            <SepaChecklist criteria={sepaData.criteria} passCount={sepaData.passCount} totalCount={sepaData.totalCount} />
          )}

          {/* Trade Plan */}
          {hasPlan && (
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="px-3 py-2 border-b border-border/50 bg-muted/20">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Trade Plan</span>
              </div>
              <div className="p-3 space-y-2 text-xs">
                <div className="flex justify-between"><span className="text-accent">Entry</span><span className="font-bold tabular-nums">{c.planEntry}</span></div>
                <div className="flex justify-between"><span className="text-loss">Stop</span><span className="font-bold tabular-nums text-loss">{c.planStop}</span></div>
                <div className="flex justify-between"><span className="text-profit">Target</span><span className="font-bold tabular-nums text-profit">{c.planTarget}</span></div>
                {rr != null && (
                  <div className="flex justify-between border-t border-border pt-2">
                    <span className="text-muted-foreground">R:R</span>
                    <span className={cn("font-bold tabular-nums", rr >= 3 ? "text-profit" : "")}>{rr.toFixed(1)} : 1</span>
                  </div>
                )}
                {c.planShares && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Size</span>
                    <span className="font-bold tabular-nums">{c.planShares} shares</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Key metrics */}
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
                c.earningsDays != null && c.earningsDays <= 5 ? "text-loss" : ""
              )}>{c.earningsDays != null ? `${c.earningsDays}d` : "–"}</p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <span className="text-[9px] font-medium uppercase text-muted-foreground">Rel Strength</span>
              <p className={cn("text-xs font-bold mt-0.5",
                c.relativeStrength != null && c.relativeStrength >= 70 ? "text-profit" : ""
              )}>{c.relativeStrength ?? "–"}</p>
            </div>
          </div>

          {/* Risk note */}
          {c.riskNote && (
            <div className="rounded-xl border border-regime-cautious/30 bg-regime-cautious/[0.04] p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <Shield className="h-3 w-3 text-regime-cautious" />
                <span className="text-[10px] font-semibold uppercase text-regime-cautious">Risk</span>
              </div>
              <p className="text-xs leading-relaxed text-regime-cautious/90">{c.riskNote}</p>
            </div>
          )}

          {/* No agent data */}
          {!c.explanation && !c.setupType && (
            <div className="rounded-xl border border-accent/20 bg-accent/[0.04] p-4 text-center">
              <Microscope className="h-5 w-5 text-accent mx-auto mb-2" />
              <p className="text-xs font-medium">AI enrichment pending</p>
              <p className="text-[10px] text-muted-foreground mt-1">
                Score is from deterministic SEPA analysis. Run Deep Analysis for full AI assessment.
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="space-y-2 pt-1 pb-2">
            <button onClick={handleAnalyze} disabled={analyzing} className={cn(
              "flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all tap-scale",
              analyzing ? "bg-muted text-muted-foreground cursor-not-allowed" : "bg-accent text-accent-foreground hover:bg-accent/90 shadow-sm glow-accent"
            )}>
              {analyzing ? <><Loader2 className="h-4 w-4 animate-spin" /> Analyzing…</> : <><Microscope className="h-4 w-4" /> Deep Analysis</>}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/chat?prompt=${encodeURIComponent(`Draft a trade plan for ${c.symbol}`)}`}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs font-semibold hover:bg-muted/60 tap-scale">
                <FileText className="h-3.5 w-3.5" /> Draft Plan
              </Link>
              <Link href="/watchlist"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs font-semibold hover:bg-muted/60 tap-scale">
                <Eye className="h-3.5 w-3.5" /> Watchlist
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ── Page ──────────────────────────────────────────────── */

export default function DiscoverPage() {
  const router = useRouter();
  const { regime, isLoading: regimeLoading } = useMarketRegime();
  const { watchlist, onDeck, actionable, counts, isLoading, error, mutate } = useDiscoverPipeline();
  const { trigger: triggerPromote } = usePromoteCandidate();
  const { trigger: triggerDemote } = useDemoteCandidate();
  const { trigger: triggerReject } = useRejectCandidate();

  const [selectedCandidate, setSelectedCandidate] = useState<DiscoverCandidate | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number } | null>(null);
  const [scanSymbols, setScanSymbols] = useState<string[]>([]);

  const totalActive = counts.WATCHLIST + counts.ON_DECK + counts.ACTIONABLE;

  async function handleRefresh() {
    setRefreshing(true);
    setScanStatus("Starting scan...");
    setScanProgress(null);
    setScanSymbols([]);

    try {
      const resp = await fetch("/api/discover/scan", { method: "POST" });
      const data = await resp.json();

      if (!resp.ok) {
        setScanStatus(data.error || "Scan failed");
        setTimeout(() => { setRefreshing(false); setScanStatus(null); }, 3000);
        return;
      }

      const scanId = data.scanId;
      if (!scanId) {
        setScanStatus("Scan started — refreshing...");
        setTimeout(() => { mutate(); setRefreshing(false); setScanStatus(null); }, 3000);
        return;
      }

      // Connect to SSE for live progress
      setScanStatus("Building candidate universe...");
      const es = new EventSource(`/api/discover/scan/stream?scanId=${scanId}`);

      es.addEventListener("scan.phase", (e) => {
        const d = JSON.parse(e.data);
        setScanStatus(d.message || d.phase);
      });

      es.addEventListener("scan.started", (e) => {
        const d = JSON.parse(e.data);
        const symbols = (d.candidates || []).map((c: { symbol: string }) => c.symbol);
        setScanSymbols(symbols);
        setScanStatus(`Scanning ${symbols.length} stocks...`);
        setScanProgress({ done: 0, total: symbols.length });
      });

      es.addEventListener("scan.analyzing", (e) => {
        const d = JSON.parse(e.data);
        setScanStatus(`Analyzing ${d.symbol}...`);
        if (d.progress != null && d.total) {
          setScanProgress({ done: d.progress, total: d.total });
        }
      });

      es.addEventListener("scan.stock_complete", (e) => {
        const d = JSON.parse(e.data);
        const score = d.result?.score ?? 0;
        const status = score >= 50 ? "✓" : "·";
        setScanStatus(`${d.symbol} ${status} ${score > 0 ? `score ${score}` : "filtered"}`);
        if (d.progress != null && d.total) {
          setScanProgress({ done: d.progress, total: d.total });
        }
      });

      es.addEventListener("scan.complete", (e) => {
        const d = JSON.parse(e.data);
        setScanStatus(`Scan complete — ${d.qualified || 0} candidates added to watchlist`);
        es.close();
        setTimeout(() => {
          mutate();
          setRefreshing(false);
          setScanStatus(null);
          setScanProgress(null);
          setScanSymbols([]);
        }, 2000);
      });

      es.addEventListener("scan.error", (e) => {
        const d = JSON.parse(e.data);
        setScanStatus(`Error: ${d.message}`);
        es.close();
        setTimeout(() => {
          mutate();
          setRefreshing(false);
          setScanStatus(null);
        }, 3000);
      });

      es.onerror = () => {
        setScanStatus("Scan in progress...");
        // SSE might reconnect on its own; give it time, then poll
        setTimeout(() => {
          es.close();
          mutate();
          setRefreshing(false);
          setScanStatus(null);
        }, 10000);
      };
    } catch (err) {
      setScanStatus("Failed to start scan");
      setTimeout(() => { setRefreshing(false); setScanStatus(null); }, 3000);
    }
  }

  async function handlePromote(id: number) {
    await triggerPromote({ id });
    mutate();
  }

  async function handleDemote(id: number) {
    await triggerDemote({ id });
    mutate();
  }

  async function handleReject(id: number) {
    const reason = prompt("Rejection reason (optional):");
    await triggerReject({ id, reason: reason || "Rejected by trader" });
    mutate();
  }

  /* ── Loading ─────────────────────────────────────────── */
  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 rounded-xl animate-shimmer bg-muted/30" />
        <div className="grid grid-cols-3 gap-4">
          <div className="h-[400px] rounded-xl animate-shimmer bg-muted/30" />
          <div className="h-[400px] rounded-xl animate-shimmer bg-muted/30" />
          <div className="h-[400px] rounded-xl animate-shimmer bg-muted/30" />
        </div>
      </div>
    );
  }

  if (error) {
    return <EmptyState icon={Radar} title="Failed to load pipeline" description={error.message ?? "Unexpected error"} />;
  }

  return (
    <div className="space-y-4">
      {/* ── Market Context ──────────────────────────────── */}
      <div className="flex items-center justify-between gap-4">
        <MarketContextBar regime={regime} />
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-all",
              refreshing
                ? "bg-muted text-muted-foreground cursor-not-allowed"
                : "bg-accent text-accent-foreground hover:brightness-110 active:scale-[0.98]"
            )}
          >
            {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh Watchlist
          </button>
        </div>
      </div>

      {/* ── Live Scan Progress ──────────────────────────── */}
      {refreshing && scanStatus && (
        <div className="rounded-xl border border-accent/20 bg-gradient-to-r from-accent/[0.04] via-transparent to-profit/[0.03] p-4 space-y-3 animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="relative rounded-lg bg-accent/10 p-2">
              <Radar className="h-5 w-5 text-accent animate-spin" style={{ animationDuration: "3s" }} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{scanStatus}</p>
              {scanProgress && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {scanProgress.done} / {scanProgress.total} stocks processed
                </p>
              )}
            </div>
            {scanProgress && (
              <span className="text-sm font-bold tabular-nums text-accent">
                {scanProgress.total > 0 ? Math.round((scanProgress.done / scanProgress.total) * 100) : 0}%
              </span>
            )}
          </div>
          {scanProgress && scanProgress.total > 0 && (
            <Progress value={(scanProgress.done / scanProgress.total) * 100} className="h-1.5" />
          )}
          {/* Live symbol chips */}
          {scanSymbols.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {scanSymbols.slice(0, 30).map((sym, i) => {
                const isDone = scanProgress ? i < scanProgress.done : false;
                return (
                  <span key={sym} className={cn(
                    "rounded-md px-1.5 py-0.5 text-[9px] font-bold tabular-nums transition-all duration-300",
                    isDone ? "bg-profit/10 text-profit/70" : "bg-muted/40 text-muted-foreground/50"
                  )}>
                    {sym}
                  </span>
                );
              })}
              {scanSymbols.length > 30 && (
                <span className="text-[9px] text-muted-foreground">+{scanSymbols.length - 30} more</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Pipeline Stats ──────────────────────────────── */}
      {totalActive > 0 && !refreshing && (
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span>Pipeline: <span className="font-bold text-foreground">{counts.WATCHLIST}</span> watching</span>
          <span className="text-accent">→</span>
          <span><span className="font-bold text-foreground">{counts.ON_DECK}</span> on deck</span>
          <span className="text-accent">→</span>
          <span><span className="font-bold text-profit">{counts.ACTIONABLE}</span> actionable</span>
        </div>
      )}

      {/* ── Three-Column Board ──────────────────────────── */}
      {totalActive > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" style={{ minHeight: "calc(100vh - 280px)" }}>
          <div className="rounded-xl border border-border/50 bg-card/30 overflow-hidden flex flex-col">
            <PipelineColumn
              title="Watchlist"
              count={counts.WATCHLIST}
              stage="WATCHLIST"
              candidates={watchlist}
              selectedId={selectedCandidate?.id ?? null}
              onSelect={setSelectedCandidate}
              onPromote={handlePromote}
              onDemote={handleDemote}
              onReject={handleReject}
              emptyMessage="Click 'Refresh Watchlist' to scan for SEPA-qualified stocks"
            />
          </div>
          <div className="rounded-xl border border-accent/20 bg-card/30 overflow-hidden flex flex-col">
            <PipelineColumn
              title="On Deck"
              count={counts.ON_DECK}
              stage="ON_DECK"
              candidates={onDeck}
              selectedId={selectedCandidate?.id ?? null}
              onSelect={setSelectedCandidate}
              onPromote={handlePromote}
              onDemote={handleDemote}
              onReject={handleReject}
              emptyMessage="Promote candidates from Watchlist when their setup starts forming"
              accentClass="border-accent/20"
            />
          </div>
          <div className="rounded-xl border border-profit/20 bg-card/30 overflow-hidden flex flex-col">
            <PipelineColumn
              title="Actionable"
              count={counts.ACTIONABLE}
              stage="ACTIONABLE"
              candidates={actionable}
              selectedId={selectedCandidate?.id ?? null}
              onSelect={setSelectedCandidate}
              onPromote={handlePromote}
              onDemote={handleDemote}
              onReject={handleReject}
              onTrade={(id) => router.push(`/chat?prompt=${encodeURIComponent("Execute trade for candidate #" + id)}`)}
              emptyMessage="Move stocks here when they're near entry with a complete trade plan"
              accentClass="border-profit/20"
            />
          </div>
        </div>
      ) : !refreshing ? (
        /* ── Empty State (hidden during scan) ────────────── */
        <Card variant="glass" className="py-16">
          <EmptyState
            icon={Radar}
            title="Discover Your Next Trade"
            description="Discover scans the US equity universe for SEPA-qualified swing trading setups and organizes them into a persistent pipeline. Run a scan to populate your watchlist."
            mood="info"
          />
          <div className="flex justify-center mt-4">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-foreground hover:brightness-110 active:scale-[0.98] tap-scale"
            >
              {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />}
              Run First Scan
            </button>
          </div>
        </Card>
      ) : null}

      {/* ── Detail Panel ────────────────────────────────── */}
      {selectedCandidate && (
        <CandidateDetail
          candidate={selectedCandidate}
          onClose={() => setSelectedCandidate(null)}
        />
      )}
    </div>
  );
}
