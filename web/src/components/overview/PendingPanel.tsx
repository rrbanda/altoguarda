"use client";

import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/Card";
import { ShieldCheck, AlertTriangle, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface PendingPanelProps {
  pendingApprovals: number;
  unprotectedPositions: number;
}

export function PendingPanel({
  pendingApprovals,
  unprotectedPositions,
}: PendingPanelProps) {
  return (
    <Card>
      <CardTitle>Pending Actions</CardTitle>

      <div className="mt-3 space-y-3">
        <Link
          href="/approvals"
          className="group flex items-center gap-3 rounded-xl border border-border p-3.5 transition-all duration-200 hover:border-accent/30 hover:bg-accent/[0.03] hover:shadow-[var(--shadow-sm)]"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10">
            <ShieldCheck className="h-4 w-4 text-accent" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold">
              {pendingApprovals} approval{pendingApprovals !== 1 ? "s" : ""}{" "}
              waiting
            </p>
            <p className="text-[11px] text-muted-foreground">
              Trade proposals require your review
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0.5" />
        </Link>

        <div
          className={cn(
            "flex items-center gap-3 rounded-xl border p-3.5 transition-all duration-200",
            unprotectedPositions > 0
              ? "border-loss/30 bg-loss/[0.03] shadow-[var(--glow-loss)]"
              : "border-border"
          )}
        >
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg",
              unprotectedPositions > 0 ? "bg-loss/10" : "bg-profit/10"
            )}
          >
            <AlertTriangle
              className={cn(
                "h-4 w-4",
                unprotectedPositions > 0 ? "text-loss" : "text-profit"
              )}
            />
          </div>
          <div>
            <p className="text-sm font-semibold">
              {unprotectedPositions} unprotected position
              {unprotectedPositions !== 1 ? "s" : ""}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {unprotectedPositions > 0
                ? "CRITICAL — positions without confirmed stop-loss"
                : "All positions have confirmed stop-loss orders"}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
