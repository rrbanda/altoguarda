"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Microscope, FileText, X, Shield, Brain, ArrowRight, Bell, PlayCircle, Loader2, AlertTriangle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn, formatCurrency } from "@/lib/utils";
import { PriceChart, type ChartOverlay, type PriceLine } from "@/components/ui/PriceChart";
import { Sparkline } from "@/components/ui/Sparkline";
import { useChartData } from "@/lib/hooks/use-chart-data";
import { useQuote } from "@/lib/hooks/use-quotes";
import {
  useUpdateTradePlan,
  useSetCandidateAlert,
  useExecuteCandidate,
  type DiscoverCandidate,
} from "@/lib/hooks/use-discover-pipeline";
import { SepaChecklist } from "@/components/discovery/SepaChecklist";
import { CandidateCatalysts } from "@/components/discovery/CandidateCatalysts";
import {
  assessPlanFreshness,
  computeSmaSeries,
  distanceToPivotPct,
  lastSmaValue,
  needsAutoDraftPlan,
  resolveDisplayPrice,
  shouldRefreshAutoDraft,
  suggestPlanFromLive,
  type PriceSource,
} from "@/lib/chart/sync";
import { parsePlanEntryMid, parsePlanPrice } from "@/lib/chart/plan-levels";
import { OVERLAY_COLORS } from "@/lib/chart/colors";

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

interface Props {
  candidate: DiscoverCandidate;
  onClose: () => void;
  onPromote?: () => void;
  onDemote?: () => void;
  onReject?: () => void;
  onMutate?: () => void;
}

export function CandidateDetailPanel({
  candidate: c,
  onClose,
  onPromote,
  onDemote,
  onReject,
  onMutate,
}: Props) {
  // 252 trading days so SMA200 is accurate; chart window shows last ~90
  const { candles, isLoading: chartLoading } = useChartData(c.symbol, 252);
  const { data: quote } = useQuote(c.symbol);
  const router = useRouter();
  const { trigger: savePlan, isMutating: savingPlan } = useUpdateTradePlan();
  const { trigger: setAlert, isMutating: savingAlert } = useSetCandidateAlert();
  const { trigger: executeHandoff, isMutating: executing } = useExecuteCandidate();
  const [analyzing, setAnalyzing] = useState(false);
  const [entry, setEntry] = useState(c.planEntry ?? "");
  const [stop, setStop] = useState(c.planStop ?? "");
  const [target, setTarget] = useState(c.planTarget ?? "");
  const [shares, setShares] = useState(c.planShares?.toString() ?? "");
  const [planMsg, setPlanMsg] = useState<string | null>(null);
  const [execMsg, setExecMsg] = useState<string | null>(null);
  const [planIsAutoDraft, setPlanIsAutoDraft] = useState(false);
  const userEditedPlanRef = useRef(false);
  const lastAutoDraftRef = useRef<{
    candidateId: string;
    source: PriceSource;
  } | null>(null);

  // Reset editor only when switching cards or server plan actually changes
  useEffect(() => {
    setEntry(c.planEntry ?? "");
    setStop(c.planStop ?? "");
    setTarget(c.planTarget ?? "");
    setShares(c.planShares?.toString() ?? "");
    setPlanMsg(null);
    setExecMsg(null);
    setPlanIsAutoDraft(false);
    userEditedPlanRef.current = false;
    lastAutoDraftRef.current = null;
    // intentionally not depending on whole candidate object
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id, c.planEntry, c.planStop, c.planTarget, c.planShares]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const scanPrice = c.currentPrice ? parseFloat(c.currentPrice) : null;
  const lastClose = candles.length > 0 ? candles[candles.length - 1].close : null;
  const { price, source: priceSource } = useMemo(
    () =>
      resolveDisplayPrice({
        quoteLast: quote?.last,
        lastClose,
        scanPrice,
      }),
    [quote?.last, lastClose, scanPrice]
  );

  const pivot = c.pivotPrice ? parseFloat(c.pivotPrice) : null;

  // Auto-draft entry/stop/target when no saved plan (upgrade scan → close → live)
  useEffect(() => {
    const needsDraft = needsAutoDraftPlan({
      planEntry: c.planEntry,
      planStop: c.planStop,
      planTarget: c.planTarget,
    });
    if (
      !shouldRefreshAutoDraft({
        needsDraft,
        price,
        priceSource,
        candidateId: String(c.id),
        lastDraft: lastAutoDraftRef.current,
        userEdited: userEditedPlanRef.current,
      })
    ) {
      return;
    }
    if (price == null || !priceSource) return;

    const next = suggestPlanFromLive({
      currentPrice: price,
      pivotPrice: pivot,
    });
    setEntry(next.entry);
    setStop(next.stop);
    setTarget(next.target);
    setPlanIsAutoDraft(true);
    lastAutoDraftRef.current = { candidateId: String(c.id), source: priceSource };
    const srcLabel =
      priceSource === "live"
        ? "live"
        : priceSource === "last_close"
          ? "last close"
          : "scan";
    setPlanMsg(
      `Auto-draft from ${srcLabel} ${formatCurrency(price)} (R:R ${next.rewardRisk.toFixed(1)}) — Save plan to persist`
    );
  }, [
    c.id,
    c.planEntry,
    c.planStop,
    c.planTarget,
    price,
    priceSource,
    pivot,
  ]);

  function markPlanEdited() {
    userEditedPlanRef.current = true;
    setPlanIsAutoDraft(false);
  }

  const entryNum = parsePlanPrice(entry);
  const stopNum = parsePlanPrice(stop);
  const targetNum = parsePlanPrice(target);

  const autoRr = useMemo(() => {
    if (!entryNum || !stopNum || !targetNum || entryNum === stopNum) return null;
    return Math.round(((targetNum - entryNum) / Math.abs(entryNum - stopNum)) * 100) / 100;
  }, [entryNum, stopNum, targetNum]);

  const liveDistPct = useMemo(
    () => distanceToPivotPct(price, pivot),
    [price, pivot]
  );

  const sma50Series = useMemo(() => computeSmaSeries(candles, 50), [candles]);
  const sma200Series = useMemo(() => computeSmaSeries(candles, 200), [candles]);
  const sma50 = lastSmaValue(sma50Series);
  const sma200 = lastSmaValue(sma200Series);

  const planFreshness = useMemo(
    () =>
      assessPlanFreshness({
        price,
        entry: entryNum,
        stop: stopNum,
        pivot,
      }),
    [price, entryNum, stopNum, pivot]
  );

  const chartOverlays: ChartOverlay[] = useMemo(() => {
    const out: ChartOverlay[] = [];
    if (sma50Series.length > 0) {
      out.push({
        id: "sma50",
        title: "SMA50",
        color: OVERLAY_COLORS.sma50(),
        data: sma50Series,
        lineWidth: 1,
        style: "solid",
      });
    }
    if (sma200Series.length > 0) {
      out.push({
        id: "sma200",
        title: "SMA200",
        color: OVERLAY_COLORS.sma200(),
        data: sma200Series,
        lineWidth: 1,
        style: "dashed",
      });
    }
    return out;
  }, [sma50Series, sma200Series]);

  const chartLines: PriceLine[] = useMemo(() => {
    const lines: PriceLine[] = [];
    if (stopNum) {
      lines.push({
        price: stopNum,
        color: "var(--color-loss)",
        label: "Stop",
        style: "dashed",
      });
    }
    if (targetNum) {
      lines.push({
        price: targetNum,
        color: "var(--color-profit)",
        label: "Target",
        style: "dashed",
      });
    }
    if (entryNum) {
      const entryNearPivot =
        pivot != null && Math.abs(entryNum - pivot) / pivot < 0.01;
      if (!entryNearPivot) {
        lines.push({
          price: entryNum,
          color: OVERLAY_COLORS.entry(),
          label: "Entry",
          style: "solid",
        });
      }
    }
    if (pivot != null) {
      lines.push({
        price: pivot,
        color: "var(--accent)",
        label: entryNum && Math.abs(entryNum - pivot) / pivot < 0.01 ? "Pivot/Entry" : "Pivot",
        style: "dotted",
      });
    }
    return lines;
  }, [stopNum, targetNum, entryNum, pivot]);

  const sepaData =
    c.sepaPassCount != null
      ? {
          criteria: c.sepaDetails
            ? JSON.parse(c.sepaDetails)
            : Array.from({ length: 8 }, (_, i) => ({
                id: i + 1,
                label: "Criterion",
                passes: i < c.sepaPassCount!,
                actual: "",
                threshold: "",
              })),
          passCount: c.sepaPassCount,
          totalCount: 8,
        }
      : null;

  let scoreHistory: number[] = [];
  if (c.scoreHistory) {
    try {
      scoreHistory = (JSON.parse(c.scoreHistory) as Array<{ score: number }>).map(
        (h) => h.score
      );
    } catch {
      /* ignore */
    }
  }

  let stageHistory: Array<{ date: string; from: string | null; to: string; note?: string }> =
    [];
  if (c.stageHistory) {
    try {
      stageHistory = JSON.parse(c.stageHistory);
    } catch {
      /* ignore */
    }
  }

  async function handleAnalyze() {
    setAnalyzing(true);
    try {
      const entryPrice = parsePlanEntryMid(entry) ?? undefined;
      const stopPrice = parsePlanPrice(stop) ?? undefined;
      const targetPrice = parsePlanPrice(target) ?? undefined;
      // Navigate with plan levels + auto=1; Analysis page triggers once (OD-AN-03).
      const q = new URLSearchParams({ symbol: c.symbol, auto: "1" });
      if (c.setupType) q.set("setup", c.setupType);
      if (entryPrice != null) q.set("entry", String(entryPrice));
      if (stopPrice != null) q.set("stop", String(stopPrice));
      if (targetPrice != null) q.set("target", String(targetPrice));
      router.push(`/analysis?${q.toString()}`);
    } catch {
      setAnalyzing(false);
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSavePlan() {
    if (!entry || !stop || !target) {
      setPlanMsg("Entry, stop, and target are required");
      return;
    }
    await savePlan({
      id: c.id,
      entry,
      stop,
      target,
      rewardRisk: autoRr ?? undefined,
      shares: shares ? parseInt(shares, 10) : undefined,
    });
    setPlanIsAutoDraft(false);
    userEditedPlanRef.current = false;
    lastAutoDraftRef.current = null;
    setPlanMsg("Plan saved");
    onMutate?.();
  }

  async function handleAlert() {
    const px =
      parsePlanPrice(entry) ??
      (c.pivotPrice ? parseFloat(c.pivotPrice) : null) ??
      price;
    await setAlert({ id: c.id, price: px });
    onMutate?.();
  }

  async function handleExecute() {
    setExecMsg(null);
    try {
      const result = await executeHandoff({ id: c.id });
      setExecMsg(
        result?.proposalId
          ? `Proposal ${result.proposalId.slice(0, 8)}… created (${result.riskGateDecision})`
          : "Handoff complete"
      );
      onMutate?.();
      if (result?.proposalId) {
        router.push(`/proposals?tab=pending`);
      }
    } catch (err) {
      setExecMsg(err instanceof Error ? err.message : "Execute failed");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${c.symbol} candidate detail`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[96vh] w-full max-w-6xl flex-col rounded-t-2xl border border-border bg-card shadow-2xl animate-fade-up sm:max-h-[90vh] sm:rounded-2xl"
        style={{ animationDuration: "180ms" }}
      >
        {/* Header */}
        <div className="shrink-0 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
                  c.score >= 80
                    ? "bg-profit/10 ring-1 ring-profit/30"
                    : c.score >= 60
                      ? "bg-accent/10 ring-1 ring-accent/20"
                      : "bg-muted ring-1 ring-border"
                )}
              >
                <span className={cn("text-lg font-bold tabular-nums", scoreColor(c.score))}>
                  {c.score}
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{c.symbol}</h2>
                  {c.setupType && c.setupType !== "NONE" && (
                    <span className="rounded-lg bg-accent/10 px-2 py-0.5 text-[10px] font-bold uppercase text-accent">
                      {c.setupType}
                    </span>
                  )}
                  <span className="rounded border border-border px-1.5 py-0 text-[9px] font-medium text-muted-foreground">
                    {c.stage.replace("_", " ")}
                  </span>
                </div>
                {c.companyName && (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.companyName}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {price != null && (
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-sm font-bold tabular-nums text-foreground">
                  {formatCurrency(price)}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {priceSource === "live"
                    ? "live"
                    : priceSource === "last_close"
                      ? "last close"
                      : "scan"}
                </span>
              </span>
            )}
            {liveDistPct != null && pivot != null && (
              <span>
                vs pivot{" "}
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    liveDistPct >= 0 ? "text-profit" : "text-foreground"
                  )}
                >
                  {liveDistPct > 0 ? "+" : ""}
                  {liveDistPct.toFixed(1)}%
                </span>
              </span>
            )}
            {c.relativeStrength != null && (
              <span>
                RS{" "}
                <span
                  className={cn(
                    "font-semibold",
                    c.relativeStrength >= 70 ? "text-profit" : "text-foreground"
                  )}
                >
                  {c.relativeStrength}
                </span>
              </span>
            )}
            {c.baseScore != null && <span>Base {c.baseScore}/55</span>}
            {sepaData && (
              <span
                className={cn(
                  "font-semibold",
                  sepaData.passCount >= 7 ? "text-profit" : "text-foreground"
                )}
              >
                SEPA {sepaData.passCount}/8
              </span>
            )}
            <span>Added {daysAgo(c.addedAt)}</span>
            {scoreHistory.length >= 2 && (
              <Sparkline data={scoreHistory} height={18} className="ml-auto w-24" />
            )}
          </div>
        </div>

        {/* Body — two columns on desktop */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {planFreshness.status !== "ok" && (
            <div
              className={cn(
                "mb-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed",
                planFreshness.status === "below_stop"
                  ? "border-loss/40 bg-loss/5 text-loss"
                  : "border-regime-moderate/40 bg-regime-moderate/5 text-regime-moderate"
              )}
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{planFreshness.message}</span>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.9fr)]">
            {/* Left: chart + analysis */}
            <div className="space-y-4">
              {candles.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-border">
                  <PriceChart
                    data={candles}
                    lines={chartLines}
                    overlays={chartOverlays}
                    height={340}
                    showVolume
                    visibleBars={90}
                  />
                  <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border/60 bg-muted/15 px-3 py-1.5 text-[10px] text-muted-foreground">
                    {sma50 != null && (
                      <span>
                        SMA50{" "}
                        <span className="font-semibold tabular-nums text-foreground">
                          {formatCurrency(sma50)}
                        </span>
                      </span>
                    )}
                    {sma200 != null && (
                      <span>
                        SMA200{" "}
                        <span className="font-semibold tabular-nums text-foreground">
                          {formatCurrency(sma200)}
                        </span>
                      </span>
                    )}
                    {pivot != null && (
                      <span>
                        Pivot{" "}
                        <span className="font-semibold tabular-nums text-foreground">
                          {formatCurrency(pivot)}
                        </span>
                      </span>
                    )}
                    {price != null && sma50 != null && (
                      <span>
                        vs SMA50{" "}
                        <span
                          className={cn(
                            "font-semibold",
                            price >= sma50 ? "text-profit" : "text-loss"
                          )}
                        >
                          {price >= sma50 ? "above" : "below"}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              )}
              {chartLoading && (
                <div className="h-[340px] rounded-xl animate-shimmer bg-muted/30" />
              )}

              {(c.explanation || sma50 != null) && (
                <div className="overflow-hidden rounded-xl border border-border">
                  <div className="flex items-center gap-2 border-b border-border/50 bg-muted/20 px-3 py-2">
                    <Brain className="h-3.5 w-3.5 text-accent" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Analysis
                    </span>
                    {(sma50 != null || sma200 != null) && (
                      <span className="ml-auto text-[10px] text-muted-foreground">
                        Chart is source of truth
                        {sma50 != null ? ` · 50SMA ${formatCurrency(sma50)}` : ""}
                        {sma200 != null ? ` · 200SMA ${formatCurrency(sma200)}` : ""}
                      </span>
                    )}
                  </div>
                  <div className="max-h-48 space-y-2 overflow-y-auto p-3">
                    {sma50 != null && (
                      <p className="text-xs leading-relaxed text-foreground/90">
                        Structure (from chart bars): price{" "}
                        {price != null ? formatCurrency(price) : "—"}
                        {price != null && price >= sma50
                          ? " holds above"
                          : " is below"}{" "}
                        SMA50 {formatCurrency(sma50)}
                        {sma200 != null ? ` / SMA200 ${formatCurrency(sma200)}` : ""}.
                        Invalidation: daily close below SMA50.
                      </p>
                    )}
                    {c.explanation && (
                      <p className="text-sm leading-relaxed text-foreground/85">
                        {c.explanation}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Score breakdown */}
              <div className="rounded-xl border border-border p-4">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Score breakdown
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-muted-foreground">Base</span>
                    <p className="font-bold tabular-nums">{c.baseScore ?? "–"}/55</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-accent/80"
                        style={{
                          width: `${Math.min(100, ((c.baseScore ?? 0) / 55) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Composite</span>
                    <p className="font-bold tabular-nums">{c.score}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-foreground/70"
                        style={{ width: `${Math.min(100, c.score)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">SEPA</span>
                    <p className="font-bold tabular-nums">
                      {c.sepaPassCount != null ? `${c.sepaPassCount}/8` : "–"}
                    </p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-profit/80"
                        style={{
                          width: `${((c.sepaPassCount ?? 0) / 8) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">RS</span>
                    <p className="font-bold tabular-nums">{c.relativeStrength ?? "–"}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-regime-moderate/80"
                        style={{
                          width: `${Math.min(100, c.relativeStrength ?? 0)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
                  <span>
                    TV{" "}
                    <span className="font-semibold text-foreground">
                      {c.tvConsensus ?? "–"}
                    </span>
                  </span>
                  <span>
                    Volume{" "}
                    <span className="font-semibold text-foreground">
                      {c.volumeSignal ?? "–"}
                    </span>
                  </span>
                  {(liveDistPct != null || c.distanceToPivotPct != null) && (
                    <span>
                      Pivot{" "}
                      <span className="font-semibold tabular-nums text-foreground">
                        {(liveDistPct ?? parseFloat(c.distanceToPivotPct!)) > 0
                          ? "+"
                          : ""}
                        {(liveDistPct ?? parseFloat(c.distanceToPivotPct!)).toFixed(1)}%
                      </span>
                      {liveDistPct != null && (
                        <span className="text-muted-foreground"> live</span>
                      )}
                    </span>
                  )}
                </div>
              </div>

              {sepaData && (
                <SepaChecklist
                  criteria={sepaData.criteria}
                  passCount={sepaData.passCount}
                  totalCount={sepaData.totalCount}
                />
              )}

              <CandidateCatalysts
                symbol={c.symbol}
                earningsDays={c.earningsDays}
              />

              {stageHistory.length > 0 && (
                <div className="rounded-xl border border-border p-4">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Stage history
                  </p>
                  <ul className="space-y-1.5">
                    {[...stageHistory].reverse().slice(0, 8).map((h, i) => (
                      <li key={`${h.date}-${i}`} className="text-[11px] text-muted-foreground">
                        <span className="tabular-nums text-foreground/80">
                          {new Date(h.date).toLocaleString()}
                        </span>
                        {" — "}
                        {h.from ?? "∅"} → {h.to}
                        {h.note ? ` (${h.note})` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {c.riskNote && (
                <div className="rounded-xl border border-regime-cautious/30 bg-regime-cautious/[0.04] p-4">
                  <div className="mb-1 flex items-center gap-1.5">
                    <Shield className="h-3 w-3 text-regime-cautious" />
                    <span className="text-[10px] font-semibold uppercase text-regime-cautious">
                      Risk / lessons
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-regime-cautious/90">
                    {c.riskNote}
                  </p>
                </div>
              )}
            </div>

            {/* Right: trade plan + actions */}
            <div className="space-y-4 lg:sticky lg:top-0 lg:self-start">
              <div className="overflow-hidden rounded-xl border border-border">
                <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/20 px-4 py-2.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Trade plan
                  </span>
                  {planIsAutoDraft && (
                    <span className="rounded border border-regime-moderate/30 bg-regime-moderate/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-regime-moderate">
                      Auto-draft
                    </span>
                  )}
                </div>
                <div className="space-y-3 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
                    <label className="block text-[10px] text-muted-foreground">
                      Entry
                      <input
                        value={entry}
                        onChange={(e) => {
                          markPlanEdited();
                          setEntry(e.target.value);
                        }}
                        className="mt-0.5 w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm placeholder:text-muted-foreground/50"
                        placeholder={
                          pivot != null
                            ? `e.g. near pivot ${formatCurrency(pivot)}`
                            : "e.g. entry zone"
                        }
                      />
                    </label>
                    <label className="block text-[10px] text-muted-foreground">
                      Stop
                      <input
                        value={stop}
                        onChange={(e) => {
                          markPlanEdited();
                          setStop(e.target.value);
                        }}
                        className="mt-0.5 w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm placeholder:text-muted-foreground/50"
                        placeholder={
                          sma50 != null
                            ? `e.g. below SMA50 ${formatCurrency(sma50)}`
                            : "e.g. stop price"
                        }
                      />
                    </label>
                    <label className="block text-[10px] text-muted-foreground">
                      Target
                      <input
                        value={target}
                        onChange={(e) => {
                          markPlanEdited();
                          setTarget(e.target.value);
                        }}
                        className="mt-0.5 w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm placeholder:text-muted-foreground/50"
                        placeholder="e.g. target price"
                      />
                    </label>
                  </div>
                  <div className="flex items-end justify-between gap-3">
                    <label className="flex-1 text-[10px] text-muted-foreground">
                      Shares
                      <input
                        value={shares}
                        onChange={(e) => setShares(e.target.value)}
                        className="mt-0.5 w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm"
                        placeholder="optional"
                      />
                    </label>
                    <div className="pb-2 text-sm">
                      <span className="text-muted-foreground">R:R </span>
                      <span
                        className={cn(
                          "font-bold tabular-nums",
                          autoRr != null && autoRr >= 3 ? "text-profit" : ""
                        )}
                      >
                        {autoRr != null ? `${autoRr.toFixed(1)} : 1` : "–"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSavePlan}
                    disabled={savingPlan}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm font-semibold hover:bg-muted/60"
                  >
                    {savingPlan ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileText className="h-3.5 w-3.5" />
                    )}
                    {planIsAutoDraft ? "Save auto-draft" : "Save plan"}
                  </button>
                  {planFreshness.status !== "ok" && price != null && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = suggestPlanFromLive({
                          currentPrice: price,
                          pivotPrice: pivot,
                        });
                        setEntry(next.entry);
                        setStop(next.stop);
                        setTarget(next.target);
                        setPlanIsAutoDraft(true);
                        userEditedPlanRef.current = false;
                        if (priceSource) {
                          lastAutoDraftRef.current = {
                            candidateId: String(c.id),
                            source: priceSource,
                          };
                        }
                        setPlanMsg(
                          `Draft synced to live $${price.toFixed(2)} — Save plan to persist`
                        );
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-regime-moderate/40 bg-regime-moderate/10 px-3 py-2 text-xs font-semibold text-regime-moderate hover:bg-regime-moderate/20"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Sync plan to live price
                    </button>
                  )}
                  {planMsg && <p className="text-[11px] text-muted-foreground">{planMsg}</p>}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-border p-4">
                <div className="flex flex-wrap gap-2">
                  {onPromote && (
                    <button
                      type="button"
                      onClick={onPromote}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-accent/10 px-3 py-2.5 text-sm font-semibold text-accent hover:bg-accent/20"
                    >
                      <ArrowRight className="h-3.5 w-3.5" /> Promote
                    </button>
                  )}
                  {onDemote && (
                    <button
                      type="button"
                      onClick={onDemote}
                      className="inline-flex items-center justify-center rounded-lg border border-border px-3 py-2.5 text-sm font-medium hover:bg-muted"
                    >
                      Demote
                    </button>
                  )}
                  {onReject && (
                    <button
                      type="button"
                      onClick={onReject}
                      className="inline-flex items-center justify-center rounded-lg border border-loss/30 px-3 py-2.5 text-sm font-medium text-loss hover:bg-loss/10"
                    >
                      Reject
                    </button>
                  )}
                </div>

                {(c.stage === "ACTIONABLE" || c.stage === "ON_DECK") && (
                  <button
                    type="button"
                    onClick={handleAlert}
                    disabled={savingAlert}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2.5 text-sm font-semibold hover:bg-muted/60"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {c.alertActive ? "Update alert at entry/pivot" : "Set price alert"}
                  </button>
                )}

                {c.stage === "ACTIONABLE" && (
                  <button
                    type="button"
                    onClick={handleExecute}
                    disabled={executing}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-profit px-4 py-3 text-sm font-semibold text-white hover:bg-profit/90"
                  >
                    {executing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <PlayCircle className="h-4 w-4" />
                    )}
                    Handoff to proposal
                  </button>
                )}
                {execMsg && <p className="text-[11px] text-muted-foreground">{execMsg}</p>}

                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={analyzing}
                  className={cn(
                    "flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all tap-scale",
                    analyzing
                      ? "cursor-not-allowed bg-muted text-muted-foreground"
                      : "bg-accent text-accent-foreground hover:bg-accent/90 shadow-sm"
                  )}
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Analyzing…
                    </>
                  ) : (
                    <>
                      <Microscope className="h-4 w-4" /> Deep Analysis
                    </>
                  )}
                </button>
                <Link
                  href={`/chat?prompt=${encodeURIComponent(`Draft a trade plan for ${c.symbol}`)}`}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm font-semibold hover:bg-muted/60 tap-scale"
                >
                  <FileText className="h-3.5 w-3.5" /> Chat draft plan
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
