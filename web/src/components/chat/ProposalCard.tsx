"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface ProposalData {
  proposalId: string;
  symbol: string;
  side: string;
  setupType: string;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  quantity: number;
  riskAmount: number;
  riskPct: number;
  rewardToRisk: number;
  riskGateDecision: string;
  reasons: string[];
  regime?: string;
  equity?: number;
}

type CardStatus = "pending" | "approving" | "approved" | "rejecting" | "rejected" | "error";

export function ProposalCard({ proposal }: { proposal: ProposalData }) {
  const [status, setStatus] = useState<CardStatus>("pending");
  const [error, setError] = useState<string | null>(null);

  const isBlocked = proposal.riskGateDecision === "BLOCK";
  const isReview = proposal.riskGateDecision === "REQUIRES_REVIEW";
  const canApprove = !isBlocked && status === "pending";

  async function handleApprove() {
    setStatus("approving");
    setError(null);
    try {
      const res = await fetch(`/api/proposals/${proposal.proposalId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedBy: "chat-user" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Approval failed (${res.status})`);
      }
      setStatus("approved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
      setStatus("error");
    }
  }

  async function handleReject() {
    setStatus("rejecting");
    setError(null);
    try {
      const res = await fetch(`/api/proposals/${proposal.proposalId}/reject`, {
        method: "POST",
      });
      if (!res.ok) throw new Error(`Rejection failed (${res.status})`);
      setStatus("rejected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rejection failed");
      setStatus("error");
    }
  }

  const riskPer = Math.abs(proposal.entryPrice - proposal.stopPrice);
  const positionValue = proposal.quantity * proposal.entryPrice;

  return (
    <div className="my-2 rounded-xl border border-border bg-card p-4 text-sm">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-bold text-foreground">{proposal.symbol}</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold",
              proposal.side === "BUY"
                ? "bg-green-500/10 text-green-500"
                : "bg-red-500/10 text-red-500",
            )}
          >
            {proposal.side}
          </span>
          <span className="text-xs text-muted-foreground">{proposal.setupType}</span>
        </div>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-semibold",
            isBlocked
              ? "bg-red-500/10 text-red-500"
              : isReview
                ? "bg-yellow-500/10 text-yellow-500"
                : "bg-green-500/10 text-green-500",
          )}
        >
          {proposal.riskGateDecision}
        </span>
      </div>

      {/* Price levels */}
      <div className="mb-3 grid grid-cols-3 gap-3 text-xs">
        <div>
          <div className="text-muted-foreground">Entry</div>
          <div className="font-mono font-medium">${proposal.entryPrice.toFixed(2)}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Stop</div>
          <div className="font-mono font-medium text-red-400">${proposal.stopPrice.toFixed(2)}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Target</div>
          <div className="font-mono font-medium text-green-400">${proposal.targetPrice.toFixed(2)}</div>
        </div>
      </div>

      {/* Sizing */}
      <div className="mb-3 grid grid-cols-4 gap-3 text-xs">
        <div>
          <div className="text-muted-foreground">Shares</div>
          <div className="font-mono font-medium">{proposal.quantity}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Risk</div>
          <div className="font-mono font-medium">${proposal.riskAmount.toFixed(0)}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Risk %</div>
          <div className="font-mono font-medium">{proposal.riskPct.toFixed(2)}%</div>
        </div>
        <div>
          <div className="text-muted-foreground">R:R</div>
          <div className="font-mono font-medium">{proposal.rewardToRisk.toFixed(1)}</div>
        </div>
      </div>

      {/* Position value */}
      <div className="mb-3 text-xs text-muted-foreground">
        Position: ${positionValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
        {proposal.regime && <> · Regime: {proposal.regime}</>}
        {proposal.equity && <> · Risk/share: ${riskPer.toFixed(2)}</>}
      </div>

      {/* Block reasons */}
      {proposal.reasons.length > 0 && (
        <div className="mb-3 rounded-lg bg-muted/50 p-2 text-xs">
          {proposal.reasons.map((r, i) => (
            <div key={i} className="text-muted-foreground">
              {isBlocked ? "⛔" : "⚠️"} {r}
            </div>
          ))}
        </div>
      )}

      {/* Status messages */}
      {status === "approved" && (
        <div className="rounded-lg bg-green-500/10 p-2 text-xs font-medium text-green-500">
          Approved — bracket order submitted
        </div>
      )}
      {status === "rejected" && (
        <div className="rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground">
          Proposal rejected
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-500/10 p-2 text-xs text-red-400">{error}</div>
      )}

      {/* Action buttons */}
      {!isBlocked && (status === "pending" || status === "approving" || status === "rejecting") && (
        <div className="mt-3 flex gap-2">
          <button
            onClick={handleApprove}
            disabled={status !== "pending"}
            className="rounded-lg bg-green-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-green-500 disabled:opacity-50"
          >
            {status === "approving" ? "Approving…" : "Approve"}
          </button>
          <button
            onClick={handleReject}
            disabled={status !== "pending"}
            className="rounded-lg border border-border px-4 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            {status === "rejecting" ? "Rejecting…" : "Reject"}
          </button>
        </div>
      )}
    </div>
  );
}
