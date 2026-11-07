"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Loader2, AlertTriangle } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { useQuote } from "@/lib/hooks/use-quotes";
import { useChartData } from "@/lib/hooks/use-chart-data";
import {
  useUpdateTradePlan,
  type DiscoverCandidate,
} from "@/lib/hooks/use-discover-pipeline";
import {
  assessPlanFreshness,
  computeSmaSeries,
  lastSmaValue,
  needsAutoDraftPlan,
  resolveDisplayPrice,
  shouldRefreshAutoDraft,
  suggestPlanFromLive,
  type PriceSource,
} from "@/lib/chart/sync";
import { parsePlanPrice } from "@/lib/chart/plan-levels";

interface Props {
  candidate: DiscoverCandidate;
  onMutate?: () => void;
}

export function DetailPlanTab({ candidate: c, onMutate }: Props) {
  const { candles } = useChartData(c.symbol, 252);
  const { data: quote } = useQuote(c.symbol);
  const { trigger: savePlan, isMutating: savingPlan } = useUpdateTradePlan();

  const [entry, setEntry] = useState(c.planEntry ?? "");
  const [stop, setStop] = useState(c.planStop ?? "");
  const [target, setTarget] = useState(c.planTarget ?? "");
  const [shares, setShares] = useState(c.planShares?.toString() ?? "");
  const [planMsg, setPlanMsg] = useState<string | null>(null);
  const [planIsAutoDraft, setPlanIsAutoDraft] = useState(false);
  const userEditedPlanRef = useRef(false);
  const lastAutoDraftRef = useRef<{ candidateId: string; source: PriceSource } | null>(null);

  useEffect(() => {
    setEntry(c.planEntry ?? "");
    setStop(c.planStop ?? "");
    setTarget(c.planTarget ?? "");
    setShares(c.planShares?.toString() ?? "");
    setPlanMsg(null);
    setPlanIsAutoDraft(false);
    userEditedPlanRef.current = false;
    lastAutoDraftRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id, c.planEntry, c.planStop, c.planTarget, c.planShares]);

  const scanPrice = c.currentPrice ? parseFloat(c.currentPrice) : null;
  const lastClose = candles.length > 0 ? candles[candles.length - 1].close : null;
  const { price, source: priceSource } = useMemo(
    () => resolveDisplayPrice({ quoteLast: quote?.last, lastClose, scanPrice }),
    [quote?.last, lastClose, scanPrice]
  );
  const pivot = c.pivotPrice ? parseFloat(c.pivotPrice) : null;

  const sma50Series = useMemo(() => computeSmaSeries(candles, 50), [candles]);
  const sma50 = lastSmaValue(sma50Series);

  useEffect(() => {
    const needsDraft = needsAutoDraftPlan({ planEntry: c.planEntry, planStop: c.planStop, planTarget: c.planTarget });
    if (
      !shouldRefreshAutoDraft({
        needsDraft, price, priceSource,
        candidateId: String(c.id),
        lastDraft: lastAutoDraftRef.current,
        userEdited: userEditedPlanRef.current,
      })
    ) return;
    if (price == null || !priceSource) return;

    const next = suggestPlanFromLive({ currentPrice: price, pivotPrice: pivot });
    setEntry(next.entry);
    setStop(next.stop);
    setTarget(next.target);
    setPlanIsAutoDraft(true);
    lastAutoDraftRef.current = { candidateId: String(c.id), source: priceSource };
    const srcLabel = priceSource === "live" ? "live" : priceSource === "last_close" ? "last close" : "scan";
    setPlanMsg(`Auto-draft from ${srcLabel} ${formatCurrency(price)} (R:R ${next.rewardRisk.toFixed(1)}) — Save to persist`);
  }, [c.id, c.planEntry, c.planStop, c.planTarget, price, priceSource, pivot]);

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

  const planFreshness = useMemo(
    () => assessPlanFreshness({ price, entry: entryNum, stop: stopNum, pivot }),
    [price, entryNum, stopNum, pivot]
  );

  async function handleSavePlan() {
    if (!entry || !stop || !target) {
      setPlanMsg("Entry, stop, and target are required");
      return;
    }
    await savePlan({
      id: c.id, entry, stop, target,
      rewardRisk: autoRr ?? undefined,
      shares: shares ? parseInt(shares, 10) : undefined,
    });
    setPlanIsAutoDraft(false);
    userEditedPlanRef.current = false;
    lastAutoDraftRef.current = null;
    setPlanMsg("Plan saved");
    onMutate?.();
  }

  return (
    <div className="space-y-4 p-4">
      {planFreshness.status !== "ok" && (
        <div className={cn(
          "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed",
          planFreshness.status === "below_stop"
            ? "border-loss/40 bg-loss/5 text-loss"
            : "border-regime-moderate/40 bg-regime-moderate/5 text-regime-moderate"
        )}>
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{planFreshness.message}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border">
        <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/20 px-4 py-2.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Trade plan</span>
          {planIsAutoDraft && (
            <span className="rounded border border-regime-moderate/30 bg-regime-moderate/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-regime-moderate">
              Auto-draft
            </span>
          )}
        </div>
        <div className="space-y-3 p-4">
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-[10px] text-muted-foreground">
              Entry
              <input value={entry} onChange={(e) => { markPlanEdited(); setEntry(e.target.value); }}
                className="mt-0.5 w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm placeholder:text-muted-foreground/50"
                placeholder={pivot != null ? `e.g. ${formatCurrency(pivot)}` : "entry"} />
            </label>
            <label className="block text-[10px] text-muted-foreground">
              Stop
              <input value={stop} onChange={(e) => { markPlanEdited(); setStop(e.target.value); }}
                className="mt-0.5 w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm placeholder:text-muted-foreground/50"
                placeholder={sma50 != null ? `e.g. ${formatCurrency(sma50)}` : "stop"} />
            </label>
            <label className="block text-[10px] text-muted-foreground">
              Target
              <input value={target} onChange={(e) => { markPlanEdited(); setTarget(e.target.value); }}
                className="mt-0.5 w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm placeholder:text-muted-foreground/50"
                placeholder="target" />
            </label>
          </div>
          <div className="flex items-end justify-between gap-3">
            <label className="flex-1 text-[10px] text-muted-foreground">
              Shares
              <input value={shares} onChange={(e) => setShares(e.target.value)}
                className="mt-0.5 w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm"
                placeholder="optional" />
            </label>
            <div className="pb-2 text-sm">
              <span className="text-muted-foreground">R:R </span>
              <span className={cn("font-bold tabular-nums", autoRr != null && autoRr >= 3 ? "text-profit" : "")}>
                {autoRr != null ? `${autoRr.toFixed(1)} : 1` : "–"}
              </span>
            </div>
          </div>
          <button type="button" onClick={handleSavePlan} disabled={savingPlan}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm font-semibold hover:bg-muted/60">
            {savingPlan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            {planIsAutoDraft ? "Save auto-draft" : "Save plan"}
          </button>
          {planFreshness.status !== "ok" && price != null && (
            <button type="button"
              onClick={() => {
                const next = suggestPlanFromLive({ currentPrice: price, pivotPrice: pivot });
                setEntry(next.entry); setStop(next.stop); setTarget(next.target);
                setPlanIsAutoDraft(true); userEditedPlanRef.current = false;
                if (priceSource) lastAutoDraftRef.current = { candidateId: String(c.id), source: priceSource };
                setPlanMsg(`Draft synced to live $${price.toFixed(2)} — Save to persist`);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-regime-moderate/40 bg-regime-moderate/10 px-3 py-2 text-xs font-semibold text-regime-moderate hover:bg-regime-moderate/20">
              <AlertTriangle className="h-3.5 w-3.5" /> Sync plan to live price
            </button>
          )}
          {planMsg && <p className="text-[11px] text-muted-foreground">{planMsg}</p>}
        </div>
      </div>
    </div>
  );
}
