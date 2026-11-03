"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Microscope, FileText, X, Shield, Brain, ArrowRight, Bell, PlayCircle, Loader2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn, formatCurrency } from "@/lib/utils";
import { PriceChart, type PriceLine } from "@/components/ui/PriceChart";
import { Sparkline } from "@/components/ui/Sparkline";
import { useChartData } from "@/lib/hooks/use-chart-data";
import { useTriggerAnalysis } from "@/lib/hooks/use-analysis";
import {
  useUpdateTradePlan,
  useSetCandidateAlert,
  useExecuteCandidate,
  type DiscoverCandidate,
} from "@/lib/hooks/use-discover-pipeline";
import { SepaChecklist } from "@/components/discovery/SepaChecklist";
import { CandidateCatalysts } from "@/components/discovery/CandidateCatalysts";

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

function parsePlanNum(text: string): number | null {
  const m = text.replace(/,/g, "").match(/(\d+(\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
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
  const { candles, isLoading: chartLoading } = useChartData(c.symbol);
  const router = useRouter();
  const { trigger: triggerAnalysis } = useTriggerAnalysis();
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

  // Reset editor only when switching cards or server plan actually changes
  useEffect(() => {
    setEntry(c.planEntry ?? "");
    setStop(c.planStop ?? "");
    setTarget(c.planTarget ?? "");
    setShares(c.planShares?.toString() ?? "");
    setPlanMsg(null);
    setExecMsg(null);
    // intentionally not depending on whole candidate object
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id, c.planEntry, c.planStop, c.planTarget, c.planShares]);

  const price = c.currentPrice ? parseFloat(c.currentPrice) : null;
  const autoRr = useMemo(() => {
    const e = parsePlanNum(entry);
    const s = parsePlanNum(stop);
    const t = parsePlanNum(target);
    if (!e || !s || !t || e === s) return null;
    return Math.round(((t - e) / Math.abs(e - s)) * 100) / 100;
  }, [entry, stop, target]);

  const chartLines: PriceLine[] = [];
  if (stop) {
    const v = parsePlanNum(stop);
    if (v) chartLines.push({ price: v, color: "var(--color-loss)", label: "Stop", style: "dashed" });
  }
  if (target) {
    const v = parsePlanNum(target);
    if (v) chartLines.push({ price: v, color: "var(--color-profit)", label: "Target", style: "dashed" });
  }
  if (c.pivotPrice) {
    chartLines.push({
      price: parseFloat(c.pivotPrice),
      color: "var(--accent)",
      label: "Pivot",
      style: "dotted",
    });
  }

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
      await triggerAnalysis({ symbol: c.symbol });
      router.push(`/analysis?symbol=${c.symbol}`);
    } catch {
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
    setPlanMsg("Plan saved");
    onMutate?.();
  }

  async function handleAlert() {
    const px =
      parsePlanNum(entry) ??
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
        router.push(`/approvals`);
      }
    } catch (err) {
      setExecMsg(err instanceof Error ? err.message : "Execute failed");
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-background/30" onClick={onClose} />
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-y-auto border-l border-border bg-card/98 shadow-[-8px_0_30px_rgba(0,0,0,0.15)] backdrop-blur-md animate-fade-up" style={{ animationDuration: "200ms" }}>
        <div className="sticky top-0 z-10 bg-card/95 backdrop-blur-sm">
          <div className="p-4 pb-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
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
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold tracking-tight">{c.symbol}</h2>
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
                    <p className="mt-0.5 text-xs text-muted-foreground">{c.companyName}</p>
                  )}
                </div>
              </div>
              <button
                onClick={onClose}
                className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              {price != null && (
                <span className="font-bold tabular-nums text-foreground">
                  {formatCurrency(price)}
                </span>
              )}
              {c.relativeStrength != null && (
                <span>
                  RS{" "}
                  <span
                    className={cn(
                      "font-semibold",
                      c.relativeStrength >= 70 ? "text-profit" : ""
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
                    sepaData.passCount >= 7 ? "text-profit" : ""
                  )}
                >
                  SEPA {sepaData.passCount}/8
                </span>
              )}
              <span>Added {daysAgo(c.addedAt)}</span>
              {scoreHistory.length >= 2 && (
                <Sparkline data={scoreHistory} height={18} className="ml-auto w-20" />
              )}
            </div>
          </div>
          <div className="h-px bg-border" />
        </div>

        <div className="space-y-4 p-4">
          {candles.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-border">
              <PriceChart data={candles} lines={chartLines} height={260} showVolume />
            </div>
          )}
          {chartLoading && <div className="h-[260px] rounded-xl animate-shimmer bg-muted/30" />}

          {c.explanation && (
            <div className="overflow-hidden rounded-xl border border-border">
              <div className="flex items-center gap-2 border-b border-border/50 bg-muted/20 px-3 py-2">
                <Brain className="h-3.5 w-3.5 text-accent" />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Analysis
                </span>
              </div>
              <div className="p-3">
                <p className="text-xs leading-relaxed text-foreground/80">{c.explanation}</p>
              </div>
            </div>
          )}

          {/* C8 Score breakdown */}
          <div className="rounded-xl border border-border p-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Score breakdown
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div>
                <span className="text-muted-foreground">Base</span>
                <p className="font-bold tabular-nums">{c.baseScore ?? "–"}/55</p>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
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
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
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
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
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
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-regime-moderate/80"
                    style={{
                      width: `${Math.min(100, c.relativeStrength ?? 0)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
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
              {c.distanceToPivotPct != null && (
                <span>
                  Pivot{" "}
                  <span className="font-semibold tabular-nums text-foreground">
                    {parseFloat(c.distanceToPivotPct) > 0 ? "+" : ""}
                    {parseFloat(c.distanceToPivotPct).toFixed(1)}%
                  </span>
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

          {/* C9 Trade plan editor */}
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="border-b border-border/50 bg-muted/20 px-3 py-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Trade plan
              </span>
            </div>
            <div className="space-y-2 p-3">
              <label className="block text-[10px] text-muted-foreground">
                Entry
                <input
                  value={entry}
                  onChange={(e) => setEntry(e.target.value)}
                  className="mt-0.5 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                  placeholder="$100-$102"
                />
              </label>
              <label className="block text-[10px] text-muted-foreground">
                Stop
                <input
                  value={stop}
                  onChange={(e) => setStop(e.target.value)}
                  className="mt-0.5 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                  placeholder="$92"
                />
              </label>
              <label className="block text-[10px] text-muted-foreground">
                Target
                <input
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="mt-0.5 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                  placeholder="$120"
                />
              </label>
              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="flex-1 text-[10px] text-muted-foreground">
                  Shares
                  <input
                    value={shares}
                    onChange={(e) => setShares(e.target.value)}
                    className="mt-0.5 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                    placeholder="optional"
                  />
                </label>
                <div className="pt-4">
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
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs font-semibold hover:bg-muted/60"
              >
                {savingPlan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                Save plan
              </button>
              {planMsg && <p className="text-[11px] text-muted-foreground">{planMsg}</p>}
            </div>
          </div>

          <CandidateCatalysts
            symbol={c.symbol}
            earningsDays={c.earningsDays}
          />

          {/* D5 History */}
          {stageHistory.length > 0 && (
            <div className="rounded-xl border border-border p-3">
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
            <div className="rounded-xl border border-regime-cautious/30 bg-regime-cautious/[0.04] p-3">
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

          <div className="space-y-2 pb-2 pt-1">
            <div className="flex flex-wrap gap-2">
              {onPromote && (
                <button
                  type="button"
                  onClick={onPromote}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-accent/10 px-3 py-2 text-xs font-semibold text-accent hover:bg-accent/20"
                >
                  <ArrowRight className="h-3.5 w-3.5" /> Promote
                </button>
              )}
              {onDemote && (
                <button
                  type="button"
                  onClick={onDemote}
                  className="inline-flex items-center justify-center rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
                >
                  Demote
                </button>
              )}
              {onReject && (
                <button
                  type="button"
                  onClick={onReject}
                  className="inline-flex items-center justify-center rounded-lg border border-loss/30 px-3 py-2 text-xs font-medium text-loss hover:bg-loss/10"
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
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted/60"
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
                Handoff to proposal (approve separately)
              </button>
            )}
            {execMsg && <p className="text-[11px] text-muted-foreground">{execMsg}</p>}

            <button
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
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs font-semibold hover:bg-muted/60 tap-scale"
            >
              <FileText className="h-3.5 w-3.5" /> Chat draft plan
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
