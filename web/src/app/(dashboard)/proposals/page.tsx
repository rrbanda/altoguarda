"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Clock,
  ShieldCheck,
  ShieldX,
  TrendingUp,
  Target,
  AlertTriangle,
  FileX,
  Plus,
  X,
  Trash2,
  Loader2,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { AnalysisPanel } from "@/components/proposals/AnalysisPanel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import { cn, formatCurrency, formatPct } from "@/lib/utils";
import { regimeBgColor } from "@/lib/utils";
import { useProposals } from "@/lib/hooks/use-proposals";
import type { Proposal, MarketRegime } from "@/types/trading";

/* ================================================================
   DB -> UI mapper
   ================================================================ */

interface DbProposal {
  proposalId: string;
  symbol: string;
  companyName: string;
  side: string;
  setupType: string;
  entryPrice: string;
  stopPrice: string;
  targetPrice: string;
  quantity: number;
  riskAmount: string;
  riskPct: string;
  rewardToRisk: string;
  regimeAtPlan: string;
  sepaScore: string;
  rsRating: number;
  heatBefore: string;
  heatAfter: string;
  maxHeat: string;
  positionCountBefore: number;
  positionCountAfter: number;
  maxPositions: number;
  riskGateDecision: string;
  createdAt: string;
  expiresAt: string;
  status: string;
  rationale: string;
  catalyst?: string;
  sectorExposure?: string;
  bullCase?: string;
  bearCase?: string;
  debateSummary?: string;
  riskAssessment?: Record<string, unknown>;
  analystReports?: Record<string, unknown>;
  confidence?: string;
  timeHorizon?: string;
  convictionRating?: string;
  instrumentIdentity?: Record<string, unknown>;
  pastLessonsUsed?: Record<string, unknown>[];
}

function mapDbProposal(dbProp: DbProposal): Proposal {
  return {
    proposalId: dbProp.proposalId,
    symbol: dbProp.symbol,
    companyName: dbProp.companyName,
    side: dbProp.side as Proposal["side"],
    setupType: dbProp.setupType as Proposal["setupType"],
    entryPrice: parseFloat(dbProp.entryPrice),
    stopPrice: parseFloat(dbProp.stopPrice),
    targetPrice: parseFloat(dbProp.targetPrice),
    quantity: dbProp.quantity,
    riskAmount: parseFloat(dbProp.riskAmount),
    riskPct: parseFloat(dbProp.riskPct),
    rewardToRisk: parseFloat(dbProp.rewardToRisk),
    regime: dbProp.regimeAtPlan as MarketRegime,
    sepaScore: dbProp.sepaScore,
    rsRating: dbProp.rsRating,
    heatBefore: parseFloat(dbProp.heatBefore),
    heatAfter: parseFloat(dbProp.heatAfter),
    maxHeat: parseFloat(dbProp.maxHeat),
    positionCountBefore: dbProp.positionCountBefore,
    positionCountAfter: dbProp.positionCountAfter,
    maxPositions: dbProp.maxPositions,
    riskGateDecision: dbProp.riskGateDecision as Proposal["riskGateDecision"],
    createdAt: dbProp.createdAt,
    expiresAt: dbProp.expiresAt,
    status: dbProp.status as Proposal["status"],
    rationale: dbProp.rationale,
    catalyst: dbProp.catalyst,
    sectorExposure: dbProp.sectorExposure,
    bullCase: dbProp.bullCase,
    bearCase: dbProp.bearCase,
    debateSummary: dbProp.debateSummary,
    riskAssessment: dbProp.riskAssessment as Record<string, unknown> | undefined,
    analystReports: dbProp.analystReports as Record<string, unknown> | undefined,
    confidence: dbProp.confidence,
    timeHorizon: dbProp.timeHorizon,
    convictionRating: dbProp.convictionRating as Proposal["convictionRating"],
    instrumentIdentity: dbProp.instrumentIdentity as Proposal["instrumentIdentity"],
    pastLessonsUsed: dbProp.pastLessonsUsed as Proposal["pastLessonsUsed"],
  };
}

/* ================================================================
   Helpers
   ================================================================ */

type TabKey = "pending" | "approved" | "rejected" | "all";

function setupBadgeColor(setup: string): string {
  switch (setup) {
    case "VCP": return "bg-blue-500/10 text-blue-500";
    case "PULLBACK": return "bg-violet-500/10 text-violet-500";
    case "BREAKOUT": return "bg-emerald-500/10 text-emerald-500";
    case "PEAD": return "bg-amber-500/10 text-amber-500";
    default: return "bg-muted text-muted-foreground";
  }
}

function statusBadge(status: string) {
  switch (status) {
    case "PENDING":
      return { bg: "bg-amber-500/10", text: "text-amber-500", border: "border-l-amber-500" };
    case "APPROVED":
    case "EXECUTED":
      return { bg: "bg-emerald-500/10", text: "text-emerald-500", border: "border-l-emerald-500" };
    case "REJECTED":
      return { bg: "bg-red-500/10", text: "text-red-500", border: "border-l-red-500/50" };
    case "EXPIRED":
    case "INVALIDATED":
      return { bg: "bg-muted", text: "text-muted-foreground", border: "border-l-border" };
    case "BLOCKED":
      return { bg: "bg-red-500/10", text: "text-red-500", border: "border-l-red-500" };
    default:
      return { bg: "bg-muted", text: "text-muted-foreground", border: "border-l-border" };
  }
}

function canDelete(status: string): boolean {
  return status !== "APPROVED";
}

function ExpiryCountdown({ expiresAt }: { expiresAt: string }) {
  const [remaining, setRemaining] = useState<string>("...");

  useEffect(() => {
    function update() {
      const diff = new Date(expiresAt).getTime() - Date.now();
      if (diff <= 0) { setRemaining("Expired"); return; }
      const mins = Math.floor(diff / 60_000);
      const secs = Math.floor((diff % 60_000) / 1000);
      setRemaining(`${mins}m ${secs.toString().padStart(2, "0")}s`);
    }
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  return (
    <span className={cn("flex items-center gap-1 text-xs font-medium", remaining === "Expired" ? "text-loss" : "text-muted-foreground")}>
      <Clock className="h-3 w-3" />
      {remaining}
    </span>
  );
}

function HeatBar({ before, after, max }: { before: number; after: number; max: number }) {
  const afterPct = (after / max) * 100;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Heat: {formatPct(before, 1).replace("+", "")} → {formatPct(after, 1).replace("+", "")} (max {formatPct(max, 1).replace("+", "")})
        </span>
      </div>
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("absolute inset-y-0 left-0 rounded-full transition-all", afterPct > 90 ? "bg-loss" : afterPct > 70 ? "bg-amber-500" : "bg-accent")}
          style={{ width: `${Math.min(afterPct, 100)}%` }}
        />
      </div>
    </div>
  );
}

/* ================================================================
   Skeletons
   ================================================================ */

function ProposalCardSkeleton() {
  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between">
        <div className="space-y-2"><Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-48" /></div>
        <Skeleton className="h-5 w-28" />
      </div>
      <div className="grid grid-cols-3 gap-4 rounded-lg bg-muted/50 p-3">
        <Skeleton className="mx-auto h-8 w-16" /><Skeleton className="mx-auto h-8 w-16" /><Skeleton className="mx-auto h-8 w-16" />
      </div>
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-1.5 w-full rounded-full" />
    </Card>
  );
}

/* ================================================================
   Delete Confirmation Dialog
   ================================================================ */

function DeleteConfirmDialog({
  open,
  symbol,
  onConfirm,
  onCancel,
  isDeleting,
}: {
  open: boolean;
  symbol: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDeleting: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Proposal</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete the proposal for <strong>{symbol}</strong>?
            This will permanently remove the proposal and its analysis data. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex-1 rounded-xl bg-loss/90 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-loss active:scale-[0.98] disabled:opacity-50"
          >
            {isDeleting ? (
              <span className="flex items-center justify-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Deleting...</span>
            ) : (
              "Delete"
            )}
          </button>
          <button
            onClick={onCancel}
            disabled={isDeleting}
            className="flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-all hover:bg-muted/80 active:scale-[0.98]"
          >
            Cancel
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ================================================================
   Proposal Card
   ================================================================ */

function ProposalCard({
  proposal,
  onApprove,
  onReject,
  onDelete,
  highlighted,
}: {
  proposal: Proposal;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onDelete: (id: string, symbol: string) => void;
  highlighted?: boolean;
}) {
  const riskDisplay = formatCurrency(proposal.riskAmount);
  const isPending = proposal.status === "PENDING";
  const badge = statusBadge(proposal.status);

  return (
    <Card
      id={`proposal-${proposal.proposalId}`}
      variant="glass"
      className={cn(
        "space-y-4 border-l-4 scroll-mt-24",
        badge.border,
        highlighted && "ring-2 ring-accent/40"
      )}
    >
      {/* Header: Symbol + Setup + Status */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold">{proposal.symbol}</h3>
            <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", setupBadgeColor(proposal.setupType))}>
              {proposal.setupType}
            </span>
            <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", regimeBgColor(proposal.regime))}>
              {proposal.regime.replace("_", " ")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{proposal.companyName}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", badge.bg, badge.text)}>
            {proposal.status}
          </span>
          {isPending && <ExpiryCountdown expiresAt={proposal.expiresAt} />}
        </div>
      </div>

      {/* Prices row */}
      <div className="grid grid-cols-3 gap-4 rounded-lg bg-muted/50 p-3">
        <div className="text-center">
          <p className="text-xs text-muted-foreground">Entry</p>
          <p className="text-sm font-semibold tabular-nums">{formatCurrency(proposal.entryPrice)}</p>
        </div>
        <div className="text-center">
          <p className="text-xs text-muted-foreground">Stop</p>
          <p className="text-sm font-semibold tabular-nums text-loss">{formatCurrency(proposal.stopPrice)}</p>
        </div>
        <div className="text-center">
          <p className="text-xs text-muted-foreground">Target</p>
          <p className="text-sm font-semibold tabular-nums text-profit">{formatCurrency(proposal.targetPrice)}</p>
        </div>
      </div>

      {/* Trade metrics */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
        <div>
          <span className="text-xs text-muted-foreground">Qty</span>
          <p className="font-medium tabular-nums">{proposal.quantity}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Risk $</span>
          <p className="font-medium tabular-nums">{riskDisplay}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Risk %</span>
          <p className="font-medium tabular-nums">{proposal.riskPct.toFixed(2)}%</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">R:R</span>
          <p className="font-medium tabular-nums text-profit">{proposal.rewardToRisk.toFixed(2)}</p>
        </div>
      </div>

      {/* Scores */}
      <div className="flex items-center gap-4 text-sm">
        <div className="flex items-center gap-1">
          <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">SEPA:</span>
          <span className="font-medium">{proposal.sepaScore}</span>
        </div>
        <div className="flex items-center gap-1">
          <Target className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">RS:</span>
          <span className="font-medium">{proposal.rsRating}</span>
        </div>
      </div>

      {/* Rationale */}
      <p className="line-clamp-2 text-sm text-muted-foreground">{proposal.rationale}</p>

      {/* Heat + Position limits */}
      <div className="space-y-2">
        <HeatBar before={proposal.heatBefore} after={proposal.heatAfter} max={proposal.maxHeat} />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Positions: {proposal.positionCountBefore} → {proposal.positionCountAfter} (max {proposal.maxPositions})
          </span>
        </div>
        {proposal.sectorExposure && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <AlertTriangle className="h-3 w-3" />
            <span>{proposal.sectorExposure}</span>
          </div>
        )}
      </div>

      {/* Risk gate */}
      <div className="flex items-center gap-2">
        {proposal.riskGateDecision === "ALLOW" ? (
          <span className="flex items-center gap-1 rounded-md bg-profit/10 px-2 py-0.5 text-xs font-semibold text-profit">
            <ShieldCheck className="h-3 w-3" /> ALLOW
          </span>
        ) : (
          <span className="flex items-center gap-1 rounded-md bg-loss/10 px-2 py-0.5 text-xs font-semibold text-loss">
            <ShieldX className="h-3 w-3" /> BLOCK
          </span>
        )}
      </div>

      {/* Multi-perspective analysis panel */}
      <AnalysisPanel
        bullCase={proposal.bullCase}
        bearCase={proposal.bearCase}
        debateSummary={proposal.debateSummary}
        riskAssessment={proposal.riskAssessment as Record<string, unknown> | undefined}
        analystReports={proposal.analystReports as Record<string, unknown> | undefined}
        confidence={proposal.confidence}
        timeHorizon={proposal.timeHorizon}
        convictionRating={proposal.convictionRating}
        instrumentIdentity={proposal.instrumentIdentity as Record<string, unknown> | undefined}
        pastLessonsUsed={proposal.pastLessonsUsed as Array<Record<string, unknown>> | undefined}
      />

      {/* Action buttons */}
      <div className="flex items-center gap-3 border-t border-border pt-4">
        {isPending && (
          <>
            <button
              onClick={() => onApprove(proposal.proposalId)}
              className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground shadow-[var(--shadow-sm)] transition-all duration-200 hover:shadow-[var(--glow-accent)] hover:brightness-110 active:scale-[0.98]"
            >
              Approve
            </button>
            <button
              onClick={() => onReject(proposal.proposalId)}
              className="flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-all duration-200 hover:bg-muted/80 active:scale-[0.98]"
            >
              Reject
            </button>
          </>
        )}
        {canDelete(proposal.status) && (
          <button
            onClick={() => onDelete(proposal.proposalId, proposal.symbol)}
            className={cn(
              "flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-loss/10 hover:text-loss active:scale-[0.98]",
              !isPending && "flex-1 justify-center"
            )}
            title="Delete proposal"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {!isPending && "Delete"}
          </button>
        )}
      </div>
    </Card>
  );
}

/* ================================================================
   Proposal Creation Form (unchanged from original)
   ================================================================ */

const SETUP_TYPES = ["VCP", "PULLBACK", "BREAKOUT", "PEAD"] as const;

function CreateProposalForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ decision: string; reasons: string[] } | null>(null);
  const [form, setForm] = useState({
    symbol: "", companyName: "", side: "BUY", setupType: "VCP",
    entryPrice: "", stopPrice: "", targetPrice: "", quantity: "", rationale: "", catalyst: "",
  });

  const entryNum = parseFloat(form.entryPrice) || 0;
  const stopNum = parseFloat(form.stopPrice) || 0;
  const targetNum = parseFloat(form.targetPrice) || 0;
  const qtyNum = parseInt(form.quantity, 10) || 0;
  const riskPerShare = entryNum > 0 && stopNum > 0 ? Math.abs(entryNum - stopNum) : 0;
  const totalRisk = riskPerShare * qtyNum;
  const rewardPerShare = targetNum > 0 && entryNum > 0 ? Math.abs(targetNum - entryNum) : 0;
  const rewardToRisk = riskPerShare > 0 ? rewardPerShare / riskPerShare : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setResult(null); setSubmitting(true);
    try {
      const res = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: form.symbol.toUpperCase(),
          companyName: form.companyName || undefined,
          side: form.side, setupType: form.setupType,
          entryPrice: parseFloat(form.entryPrice), stopPrice: parseFloat(form.stopPrice),
          targetPrice: parseFloat(form.targetPrice), quantity: parseInt(form.quantity, 10),
          rationale: form.rationale || undefined, catalyst: form.catalyst || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to create proposal"); return; }
      setResult({ decision: data.riskGateDecision, reasons: data.reasons ?? [] });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally { setSubmitting(false); }
  }

  return (
    <Card className="border-2 border-accent/30">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold">New Trade Proposal</h2>
        <button onClick={onClose} className="rounded-md p-1 hover:bg-muted transition-colors">
          <X className="h-5 w-5 text-muted-foreground" />
        </button>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Symbol *</label>
            <input required type="text" placeholder="AAPL" value={form.symbol}
              onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:border-accent focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Side</label>
            <select value={form.side} onChange={(e) => setForm({ ...form, side: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-accent focus:outline-none">
              <option value="BUY">BUY</option><option value="SELL">SELL</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Setup Type</label>
            <select value={form.setupType} onChange={(e) => setForm({ ...form, setupType: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-accent focus:outline-none">
              {SETUP_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Entry Price *</label>
            <input required type="number" step="0.01" placeholder="150.00" value={form.entryPrice}
              onChange={(e) => setForm({ ...form, entryPrice: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums focus:border-accent focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Stop Price *</label>
            <input required type="number" step="0.01" placeholder="143.00" value={form.stopPrice}
              onChange={(e) => setForm({ ...form, stopPrice: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums text-loss focus:border-accent focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Target Price *</label>
            <input required type="number" step="0.01" placeholder="168.00" value={form.targetPrice}
              onChange={(e) => setForm({ ...form, targetPrice: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums text-profit focus:border-accent focus:outline-none" />
          </div>
        </div>
        <div className="grid grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Quantity *</label>
            <input required type="number" min="1" placeholder="50" value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums focus:border-accent focus:outline-none" />
          </div>
          <div className="flex flex-col justify-end">
            <span className="text-xs text-muted-foreground">Risk/Share</span>
            <span className="text-sm font-semibold tabular-nums">{riskPerShare > 0 ? formatCurrency(riskPerShare) : "—"}</span>
          </div>
          <div className="flex flex-col justify-end">
            <span className="text-xs text-muted-foreground">Total Risk</span>
            <span className="text-sm font-semibold tabular-nums text-loss">{totalRisk > 0 ? formatCurrency(totalRisk) : "—"}</span>
          </div>
          <div className="flex flex-col justify-end">
            <span className="text-xs text-muted-foreground">R:R</span>
            <span className={cn("text-sm font-semibold tabular-nums", rewardToRisk >= 2 ? "text-profit" : rewardToRisk >= 1.5 ? "text-foreground" : "text-loss")}>
              {rewardToRisk > 0 ? rewardToRisk.toFixed(2) : "—"}
            </span>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Rationale</label>
          <textarea rows={2} placeholder="Why this trade?" value={form.rationale}
            onChange={(e) => setForm({ ...form, rationale: e.target.value })}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-accent focus:outline-none resize-none" />
        </div>
        {error && <div className="rounded-lg bg-loss/10 px-3 py-2 text-sm text-loss">{error}</div>}
        {result && (
          <div className={cn("rounded-lg px-3 py-2 text-sm", result.decision === "ALLOW" ? "bg-profit/10 text-profit" : "bg-loss/10 text-loss")}>
            <div className="flex items-center gap-2 font-semibold">
              {result.decision === "ALLOW" ? <ShieldCheck className="h-4 w-4" /> : <ShieldX className="h-4 w-4" />}
              Risk Gate: {result.decision}
            </div>
            {result.reasons.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-xs">{result.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
            )}
          </div>
        )}
        <button type="submit" disabled={submitting}
          className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground hover:bg-accent/90 transition-colors disabled:opacity-50">
          {submitting ? "Submitting..." : "Submit Proposal"}
        </button>
      </form>
    </Card>
  );
}

/* ================================================================
   Page (with Suspense for useSearchParams)
   ================================================================ */

export default function ProposalsPage() {
  return (
    <Suspense fallback={<ProposalsPageSkeleton />}>
      <ProposalsPageInner />
    </Suspense>
  );
}

function ProposalsPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Skeleton className="h-8 w-48" /><Skeleton className="h-6 w-8 rounded-full" />
      </div>
      <Skeleton className="h-10 w-80 rounded-lg" />
      <div className="grid gap-6 lg:grid-cols-2">
        <ProposalCardSkeleton /><ProposalCardSkeleton />
      </div>
    </div>
  );
}

function ProposalsPageInner() {
  const searchParams = useSearchParams();
  const { data, error, isLoading, mutate } = useProposals();
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; symbol: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Tab from URL or default to pending
  const urlTab = searchParams.get("tab") as TabKey | null;
  const highlightId = searchParams.get("id");
  const [activeTab, setActiveTab] = useState<TabKey>(urlTab ?? "pending");

  const proposals: Proposal[] = (data?.proposals ?? []).map(
    (p) => mapDbProposal(p as unknown as DbProposal),
  );

  // Deep-link from Analysis Draft Plan: /proposals?id=…
  useEffect(() => {
    if (!highlightId || !data?.proposals?.length) return;
    const raw = data.proposals.find(
      (p: { proposalId?: string }) => p.proposalId === highlightId
    ) as DbProposal | undefined;
    if (!raw) return;
    const status = raw.status;
    const tab: TabKey =
      status === "PENDING"
        ? "pending"
        : ["APPROVED", "EXECUTED"].includes(status)
          ? "approved"
          : ["REJECTED", "EXPIRED", "INVALIDATED", "BLOCKED"].includes(status)
            ? "rejected"
            : "all";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- URL deep-link tab sync
    setActiveTab(tab);
    const t = window.setTimeout(() => {
      document
        .getElementById(`proposal-${highlightId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 50);
    return () => window.clearTimeout(t);
  }, [highlightId, data?.proposals]);

  // Counts
  const pendingCount = proposals.filter((p) => p.status === "PENDING").length;
  const approvedCount = proposals.filter((p) => ["APPROVED", "EXECUTED"].includes(p.status)).length;
  const rejectedCount = proposals.filter((p) => ["REJECTED", "EXPIRED", "INVALIDATED", "BLOCKED"].includes(p.status)).length;

  // Filter by tab
  const filtered = activeTab === "all"
    ? proposals
    : activeTab === "pending"
      ? proposals.filter((p) => p.status === "PENDING")
      : activeTab === "approved"
        ? proposals.filter((p) => ["APPROVED", "EXECUTED"].includes(p.status))
        : proposals.filter((p) => ["REJECTED", "EXPIRED", "INVALIDATED", "BLOCKED"].includes(p.status));

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: "pending", label: "Pending", count: pendingCount },
    { key: "approved", label: "Approved", count: approvedCount },
    { key: "rejected", label: "Rejected", count: rejectedCount },
    { key: "all", label: "All", count: proposals.length },
  ];

  const handleApprove = useCallback(async (proposalId: string) => {
    const res = await fetch(`/api/proposals/${proposalId}/approve`, { method: "POST" });
    if (res.ok) {
      toast.success("Trade approved", { description: "Order submitted to broker" });
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error("Approval failed", { description: data.error ?? "Unknown error" });
    }
    mutate();
  }, [mutate]);

  const handleReject = useCallback(async (proposalId: string) => {
    const res = await fetch(`/api/proposals/${proposalId}/reject`, { method: "POST" });
    if (res.ok) { toast.info("Proposal rejected"); } else { toast.error("Rejection failed"); }
    mutate();
  }, [mutate]);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/proposals/${deleteTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Proposal deleted", { description: `${deleteTarget.symbol} removed` });
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error("Delete failed", { description: data.error ?? "Unknown error" });
      }
    } catch {
      toast.error("Delete failed", { description: "Network error" });
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
      mutate();
    }
  }, [deleteTarget, mutate]);

  if (isLoading) return <ProposalsPageSkeleton />;

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Trade Proposals</h1>
        <EmptyState icon={AlertTriangle} title="Failed to load proposals"
          description={error.message ?? "An unexpected error occurred."} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Trade Proposals</h1>
        {proposals.length > 0 && (
          <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-sm font-semibold text-accent">
            {proposals.length}
          </span>
        )}
        <button
          onClick={() => setShowForm(!showForm)}
          className={cn(
            "ml-auto flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
            showForm ? "bg-muted text-muted-foreground" : "bg-accent text-accent-foreground hover:bg-accent/90"
          )}
        >
          {showForm ? <><X className="h-4 w-4" /> Cancel</> : <><Plus className="h-4 w-4" /> New Proposal</>}
        </button>
      </div>

      {/* Status Tabs */}
      <div className="flex items-center gap-1 rounded-lg bg-muted/50 p-0.5 w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              activeTab === tab.key
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
            {tab.count > 0 && (
              <span className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                activeTab === tab.key
                  ? tab.key === "pending" ? "bg-amber-500/15 text-amber-500" : "bg-accent/10 text-accent"
                  : "bg-muted text-muted-foreground"
              )}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Creation form */}
      {showForm && (
        <CreateProposalForm onClose={() => setShowForm(false)} onCreated={() => { mutate(); setShowForm(false); }} />
      )}

      {/* Cards or empty state */}
      {filtered.length === 0 && !showForm ? (
        activeTab === "pending" ? (
          <EmptyState
            icon={ShieldCheck}
            title="No pending proposals"
            description="When the agent creates a trade proposal, it will appear here for your review. Approve to execute, reject to pass."
            actionLabel="Discover Setups"
            actionHref="/discover"
            secondaryLabel="Run Analysis"
            secondaryHref="/analysis"
            mood="success"
          />
        ) : (
          <EmptyState
            icon={FileX}
            title={`No ${activeTab === "all" ? "" : activeTab + " "}proposals`}
            description="Trade proposals are created when the agent finds a setup worth trading."
            actionLabel="View Pending"
            mood="info"
          />
        )
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {filtered.map((p) => (
            <ProposalCard
              key={p.proposalId}
              proposal={p}
              highlighted={highlightId === p.proposalId}
              onApprove={handleApprove}
              onReject={handleReject}
              onDelete={(id, symbol) => setDeleteTarget({ id, symbol })}
            />
          ))}
        </div>
      )}

      {/* Delete confirmation dialog */}
      <DeleteConfirmDialog
        open={!!deleteTarget}
        symbol={deleteTarget?.symbol ?? ""}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        isDeleting={isDeleting}
      />
    </div>
  );
}
