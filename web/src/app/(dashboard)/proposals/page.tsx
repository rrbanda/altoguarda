"use client";

import { useState, useEffect, useCallback } from "react";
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
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { AnalysisPanel } from "@/components/proposals/AnalysisPanel";
import { cn, formatCurrency, formatPct } from "@/lib/utils";
import { regimeBgColor } from "@/lib/utils";
import { useProposals } from "@/lib/hooks/use-proposals";
import type { Proposal, MarketRegime } from "@/types/trading";

/* ── DB → UI mapper ─────────────────────────────────────────────── */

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
  // Multi-perspective analysis
  bullCase?: string;
  bearCase?: string;
  debateSummary?: string;
  riskAssessment?: Record<string, unknown>;
  analystReports?: Record<string, unknown>;
  confidence?: string;
  timeHorizon?: string;
  // 5-tier conviction + context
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

/* ── Helpers ─────────────────────────────────────────────────────── */

function setupBadgeColor(setup: string): string {
  switch (setup) {
    case "VCP":
      return "bg-blue-500/10 text-blue-500";
    case "PULLBACK":
      return "bg-violet-500/10 text-violet-500";
    case "BREAKOUT":
      return "bg-emerald-500/10 text-emerald-500";
    case "PEAD":
      return "bg-amber-500/10 text-amber-500";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function ExpiryCountdown({ expiresAt }: { expiresAt: string }) {
  const [remaining, setRemaining] = useState<string>("…");

  useEffect(() => {
    function update() {
      const diff = new Date(expiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setRemaining("Expired");
        return;
      }
      const mins = Math.floor(diff / 60_000);
      const secs = Math.floor((diff % 60_000) / 1000);
      setRemaining(`Expires in ${mins}m ${secs.toString().padStart(2, "0")}s`);
    }
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  return (
    <span
      className={cn(
        "flex items-center gap-1 text-xs font-medium",
        remaining === "Expired" ? "text-loss" : "text-muted-foreground"
      )}
    >
      <Clock className="h-3 w-3" />
      {remaining}
    </span>
  );
}

function HeatBar({
  before,
  after,
  max,
}: {
  before: number;
  after: number;
  max: number;
}) {
  const beforePct = (before / max) * 100;
  const afterPct = (after / max) * 100;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Heat: {formatPct(before, 1).replace("+", "")} →{" "}
          {formatPct(after, 1).replace("+", "")} (max{" "}
          {formatPct(max, 1).replace("+", "")})
        </span>
      </div>
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-muted-foreground/30"
          style={{ width: `${Math.min(beforePct, 100)}%` }}
        />
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-all",
            afterPct > 90 ? "bg-loss" : afterPct > 70 ? "bg-amber-500" : "bg-accent"
          )}
          style={{ width: `${Math.min(afterPct, 100)}%` }}
        />
      </div>
    </div>
  );
}

/* ── Skeletons ───────────────────────────────────────────────────── */

function ProposalCardSkeleton() {
  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-5 w-28" />
      </div>
      <div className="grid grid-cols-3 gap-4 rounded-lg bg-muted/50 p-3">
        <Skeleton className="mx-auto h-8 w-16" />
        <Skeleton className="mx-auto h-8 w-16" />
        <Skeleton className="mx-auto h-8 w-16" />
      </div>
      <div className="grid grid-cols-4 gap-4">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-1.5 w-full rounded-full" />
      <div className="flex gap-3 border-t border-border pt-4">
        <Skeleton className="h-9 flex-1 rounded-lg" />
        <Skeleton className="h-9 flex-1 rounded-lg" />
      </div>
    </Card>
  );
}

/* ── Proposal Card ───────────────────────────────────────────────── */

function ProposalCard({
  proposal,
  onApprove,
  onReject,
}: {
  proposal: Proposal;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const riskDisplay = formatCurrency(proposal.riskAmount);
  const isPending = proposal.status === "PENDING";

  return (
    <Card variant="glass" className="space-y-4">
      {/* Header: Symbol + Setup + Status */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold">{proposal.symbol}</h3>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-xs font-semibold",
                setupBadgeColor(proposal.setupType)
              )}
            >
              {proposal.setupType}
            </span>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-xs font-medium",
                regimeBgColor(proposal.regime)
              )}
            >
              {proposal.regime.replace("_", " ")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {proposal.companyName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-500">
            {proposal.status}
          </span>
          <ExpiryCountdown expiresAt={proposal.expiresAt} />
        </div>
      </div>

      {/* Prices row */}
      <div className="grid grid-cols-3 gap-4 rounded-lg bg-muted/50 p-3">
        <div className="text-center">
          <p className="text-xs text-muted-foreground">Entry</p>
          <p className="text-sm font-semibold tabular-nums">
            {formatCurrency(proposal.entryPrice)}
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs text-muted-foreground">Stop</p>
          <p className="text-sm font-semibold tabular-nums text-loss">
            {formatCurrency(proposal.stopPrice)}
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs text-muted-foreground">Target</p>
          <p className="text-sm font-semibold tabular-nums text-profit">
            {formatCurrency(proposal.targetPrice)}
          </p>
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
          <p className="font-medium tabular-nums">
            {proposal.riskPct.toFixed(2)}%
          </p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">R:R</span>
          <p className="font-medium tabular-nums text-profit">
            {proposal.rewardToRisk.toFixed(2)}
          </p>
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
      <p className="line-clamp-2 text-sm text-muted-foreground">
        {proposal.rationale}
      </p>

      {/* Heat + Position limits */}
      <div className="space-y-2">
        <HeatBar
          before={proposal.heatBefore}
          after={proposal.heatAfter}
          max={proposal.maxHeat}
        />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Positions: {proposal.positionCountBefore} →{" "}
            {proposal.positionCountAfter} (max {proposal.maxPositions})
          </span>
        </div>
        {proposal.sectorExposure && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <AlertTriangle className="h-3 w-3" />
            <span>{proposal.sectorExposure}</span>
          </div>
        )}
      </div>

      {/* Risk gate decision */}
      <div className="flex items-center gap-2">
        {proposal.riskGateDecision === "ALLOW" ? (
          <span className="flex items-center gap-1 rounded-md bg-profit/10 px-2 py-0.5 text-xs font-semibold text-profit">
            <ShieldCheck className="h-3 w-3" />
            ALLOW
          </span>
        ) : (
          <span className="flex items-center gap-1 rounded-md bg-loss/10 px-2 py-0.5 text-xs font-semibold text-loss">
            <ShieldX className="h-3 w-3" />
            BLOCK
          </span>
        )}
      </div>

      {/* Multi-perspective analysis (TradingAgents-inspired) */}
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
        <button
          disabled={!isPending}
          onClick={() => onApprove(proposal.proposalId)}
          className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground shadow-[var(--shadow-sm)] transition-all duration-200 hover:shadow-[var(--glow-accent)] hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none"
        >
          Approve
        </button>
        <button
          disabled={!isPending}
          onClick={() => onReject(proposal.proposalId)}
          className="flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-all duration-200 hover:bg-muted/80 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Reject
        </button>
      </div>
    </Card>
  );
}

/* ── Proposal Creation Form ───────────────────────────────────────── */

const SETUP_TYPES = ["VCP", "PULLBACK", "BREAKOUT", "PEAD"] as const;

function CreateProposalForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    decision: string;
    reasons: string[];
  } | null>(null);

  const [form, setForm] = useState({
    symbol: "",
    companyName: "",
    side: "BUY",
    setupType: "VCP",
    entryPrice: "",
    stopPrice: "",
    targetPrice: "",
    quantity: "",
    rationale: "",
    catalyst: "",
  });

  // Auto-compute quantity from risk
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
    setError(null);
    setResult(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: form.symbol.toUpperCase(),
          companyName: form.companyName || undefined,
          side: form.side,
          setupType: form.setupType,
          entryPrice: parseFloat(form.entryPrice),
          stopPrice: parseFloat(form.stopPrice),
          targetPrice: parseFloat(form.targetPrice),
          quantity: parseInt(form.quantity, 10),
          rationale: form.rationale || undefined,
          catalyst: form.catalyst || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Failed to create proposal");
        return;
      }

      setResult({
        decision: data.riskGateDecision,
        reasons: data.reasons ?? [],
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-2 border-accent/30">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold">New Trade Proposal</h2>
        <button
          onClick={onClose}
          className="rounded-md p-1 hover:bg-muted transition-colors"
        >
          <X className="h-5 w-5 text-muted-foreground" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Row 1: Symbol + Side + Setup */}
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Symbol *
            </label>
            <input
              required
              type="text"
              placeholder="AAPL"
              value={form.symbol}
              onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Side
            </label>
            <select
              value={form.side}
              onChange={(e) => setForm({ ...form, side: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-accent focus:outline-none"
            >
              <option value="BUY">BUY</option>
              <option value="SELL">SELL</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Setup Type
            </label>
            <select
              value={form.setupType}
              onChange={(e) => setForm({ ...form, setupType: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-accent focus:outline-none"
            >
              {SETUP_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Prices */}
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Entry Price *
            </label>
            <input
              required
              type="number"
              step="0.01"
              placeholder="150.00"
              value={form.entryPrice}
              onChange={(e) => setForm({ ...form, entryPrice: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Stop Price *
            </label>
            <input
              required
              type="number"
              step="0.01"
              placeholder="143.00"
              value={form.stopPrice}
              onChange={(e) => setForm({ ...form, stopPrice: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums text-loss focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Target Price *
            </label>
            <input
              required
              type="number"
              step="0.01"
              placeholder="168.00"
              value={form.targetPrice}
              onChange={(e) => setForm({ ...form, targetPrice: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums text-profit focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Row 3: Quantity + computed metrics */}
        <div className="grid grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Quantity *
            </label>
            <input
              required
              type="number"
              min="1"
              placeholder="50"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums focus:border-accent focus:outline-none"
            />
          </div>
          <div className="flex flex-col justify-end">
            <span className="text-xs text-muted-foreground">Risk/Share</span>
            <span className="text-sm font-semibold tabular-nums">
              {riskPerShare > 0 ? formatCurrency(riskPerShare) : "—"}
            </span>
          </div>
          <div className="flex flex-col justify-end">
            <span className="text-xs text-muted-foreground">Total Risk</span>
            <span className="text-sm font-semibold tabular-nums text-loss">
              {totalRisk > 0 ? formatCurrency(totalRisk) : "—"}
            </span>
          </div>
          <div className="flex flex-col justify-end">
            <span className="text-xs text-muted-foreground">R:R</span>
            <span className={cn(
              "text-sm font-semibold tabular-nums",
              rewardToRisk >= 2 ? "text-profit" : rewardToRisk >= 1.5 ? "text-foreground" : "text-loss"
            )}>
              {rewardToRisk > 0 ? rewardToRisk.toFixed(2) : "—"}
            </span>
          </div>
        </div>

        {/* Row 4: Rationale */}
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            Rationale
          </label>
          <textarea
            rows={2}
            placeholder="Why this trade? What's the setup?"
            value={form.rationale}
            onChange={(e) => setForm({ ...form, rationale: e.target.value })}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-accent focus:outline-none resize-none"
          />
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-lg bg-loss/10 px-3 py-2 text-sm text-loss">
            {error}
          </div>
        )}

        {/* Risk gate result */}
        {result && (
          <div
            className={cn(
              "rounded-lg px-3 py-2 text-sm",
              result.decision === "ALLOW"
                ? "bg-profit/10 text-profit"
                : "bg-loss/10 text-loss"
            )}
          >
            <div className="flex items-center gap-2 font-semibold">
              {result.decision === "ALLOW" ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <ShieldX className="h-4 w-4" />
              )}
              Risk Gate: {result.decision}
            </div>
            {result.reasons.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-xs">
                {result.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground hover:bg-accent/90 transition-colors disabled:opacity-50"
        >
          {submitting ? "Submitting…" : "Submit Proposal"}
        </button>
      </form>
    </Card>
  );
}

/* ── Page ─────────────────────────────────────────────────────────── */

export default function ProposalsPage() {
  const { data, error, isLoading, mutate } = useProposals();
  const [showForm, setShowForm] = useState(false);

  const proposals: Proposal[] = (data?.proposals ?? []).map(
    (p) => mapDbProposal(p as unknown as DbProposal),
  );

  const handleApprove = useCallback(
    async (proposalId: string) => {
      const res = await fetch(`/api/proposals/${proposalId}/approve`, { method: "POST" });
      if (res.ok) {
        toast.success("Trade approved", { description: "Order submitted to broker" });
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error("Approval failed", { description: data.error ?? "Unknown error" });
      }
      mutate();
    },
    [mutate],
  );

  const handleReject = useCallback(
    async (proposalId: string) => {
      const res = await fetch(`/api/proposals/${proposalId}/reject`, { method: "POST" });
      if (res.ok) {
        toast.info("Proposal rejected");
      } else {
        toast.error("Rejection failed");
      }
      mutate();
    },
    [mutate],
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-6 w-8 rounded-full" />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <ProposalCardSkeleton />
          <ProposalCardSkeleton />
          <ProposalCardSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Trade Proposals</h1>
        <EmptyState
          icon={AlertTriangle}
          title="Failed to load proposals"
          description={error.message ?? "An unexpected error occurred. Please try again."}
        />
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
            showForm
              ? "bg-muted text-muted-foreground"
              : "bg-accent text-accent-foreground hover:bg-accent/90"
          )}
        >
          {showForm ? (
            <>
              <X className="h-4 w-4" />
              Cancel
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              New Proposal
            </>
          )}
        </button>
      </div>

      {/* Creation form */}
      {showForm && (
        <CreateProposalForm
          onClose={() => setShowForm(false)}
          onCreated={() => {
            mutate();
            setShowForm(false);
          }}
        />
      )}

      {/* Cards or empty state */}
      {proposals.length === 0 && !showForm ? (
        <EmptyState
          icon={FileX}
          title="No trade proposals yet"
          description="Trade proposals are created when the agent finds a setup worth trading. Each proposal includes entry, stop, target, and risk analysis — and must pass the risk gate before you can approve it."
          actionLabel="Discover Setups"
          actionHref="/discover"
          secondaryLabel="Ask Agent"
          secondaryHref="/chat"
          mood="info"
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {proposals.map((p) => (
            <ProposalCard
              key={p.proposalId}
              proposal={p}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          ))}
        </div>
      )}
    </div>
  );
}
