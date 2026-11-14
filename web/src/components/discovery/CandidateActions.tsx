"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, Bell, FileText, Loader2, Microscope, PlayCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useSetCandidateAlert,
  useExecuteCandidate,
  type DiscoverCandidate,
} from "@/lib/hooks/use-discover-pipeline";
import type { AutomationLevel } from "@/types/trading";
import { isMechanical } from "@/lib/strategy-templates";
import { parsePlanEntryMid, parsePlanPrice } from "@/lib/chart/plan-levels";
import Link from "next/link";

interface Props {
  candidate: DiscoverCandidate;
  onPromote?: () => void;
  onDemote?: () => void;
  onReject?: () => void;
  onMutate?: () => void;
  automationLevel?: AutomationLevel;
}

function promoteLabel(stage: string): string {
  if (stage === "WATCHLIST") return "Move to Setup";
  if (stage === "ON_DECK") return "Move to Triggered";
  return "Advance";
}

export function CandidateActions({ candidate: c, onPromote, onDemote, onReject, onMutate, automationLevel }: Props) {
  const router = useRouter();
  const { trigger: setAlert, isMutating: savingAlert } = useSetCandidateAlert();
  const { trigger: executeHandoff, isMutating: executing } = useExecuteCandidate();
  const [analyzing, setAnalyzing] = useState(false);
  const [execMsg, setExecMsg] = useState<string | null>(null);

  async function handleAlert() {
    const px =
      (c.planEntry ? parsePlanPrice(c.planEntry) : null) ??
      (c.pivotPrice ? parseFloat(c.pivotPrice) : null) ??
      (c.currentPrice ? parseFloat(c.currentPrice) : null);
    await setAlert({ id: c.id, price: px });
    onMutate?.();
  }

  async function handleExecute() {
    setExecMsg(null);
    try {
      const result = await executeHandoff({ id: c.id });
      if (result?.autoApproved) {
        setExecMsg(`Order submitted for ${c.symbol} (paper auto-approved)`);
        onMutate?.();
      } else if (result?.proposalId) {
        setExecMsg(
          `Proposal ${result.proposalId.slice(0, 8)}… created (${result.riskGateDecision})`
        );
        onMutate?.();
        router.push(`/proposals?tab=pending`);
      } else {
        setExecMsg("Order submitted");
        onMutate?.();
      }
    } catch (err) {
      setExecMsg(err instanceof Error ? err.message : "Submit failed");
    }
  }

  async function handleAnalyze() {
    setAnalyzing(true);
    try {
      const entryPrice = c.planEntry ? (parsePlanEntryMid(c.planEntry) ?? undefined) : undefined;
      const stopPrice = c.planStop ? (parsePlanPrice(c.planStop) ?? undefined) : undefined;
      const targetPrice = c.planTarget ? (parsePlanPrice(c.planTarget) ?? undefined) : undefined;
      const q = new URLSearchParams({ symbol: c.symbol, auto: "1" });
      if (c.setupType) q.set("setup", c.setupType);
      if (entryPrice != null) q.set("entry", String(entryPrice));
      if (stopPrice != null) q.set("stop", String(stopPrice));
      if (targetPrice != null) q.set("target", String(targetPrice));
      router.push(`/analysis?${q.toString()}`);
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="discover-action-bar">
      <div className="flex flex-wrap items-center gap-2">
        {onPromote && (
          <button type="button" onClick={onPromote}
            className="inline-flex items-center gap-1 rounded-lg bg-accent/10 px-3 py-2 text-sm font-semibold text-accent hover:bg-accent/20">
            <ArrowRight className="h-3.5 w-3.5" /> {promoteLabel(c.stage)}
          </button>
        )}
        {onDemote && (
          <button type="button" onClick={onDemote}
            className="inline-flex items-center rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted">
            Move back
          </button>
        )}
        {onReject && (
          <button type="button" onClick={onReject}
            className="inline-flex items-center rounded-lg border border-loss/30 px-3 py-2 text-sm font-medium text-loss hover:bg-loss/10">
            Pass
          </button>
        )}

        <div className="mx-1 hidden h-5 w-px bg-border sm:block" />

        {(c.stage === "ACTIONABLE" || c.stage === "ON_DECK") && (
          <button type="button" onClick={handleAlert} disabled={savingAlert}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted/60">
            <Bell className="h-3.5 w-3.5" />
            {c.alertActive ? "Update alert" : "Alert"}
          </button>
        )}

        <div className="flex-1" />

        <Link
          href={`/chat?prompt=${encodeURIComponent(`Draft a trade plan for ${c.symbol}`)}`}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted/60">
          <FileText className="h-3.5 w-3.5" /> Chat
        </Link>

        {!isMechanical(automationLevel ?? "assisted") && (
          <button type="button" onClick={handleAnalyze} disabled={analyzing}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold",
              analyzing
                ? "cursor-not-allowed bg-muted text-muted-foreground"
                : "bg-accent text-accent-foreground hover:bg-accent/90"
            )}>
            {analyzing
              ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Analyzing…</>
              : <><Microscope className="h-3.5 w-3.5" /> Full Analysis</>}
          </button>
        )}

        {(c.stage === "ACTIONABLE" || isMechanical(automationLevel ?? "assisted")) && (
          <button type="button" onClick={handleExecute} disabled={executing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-profit px-4 py-2 text-sm font-semibold text-white hover:bg-profit/90">
            {executing
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : <PlayCircle className="h-3.5 w-3.5" />}
            Submit Order
          </button>
        )}
      </div>
      {execMsg && <p className="mt-1 text-[11px] text-muted-foreground">{execMsg}</p>}
    </div>
  );
}
