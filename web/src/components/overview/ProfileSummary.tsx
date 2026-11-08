"use client";

import useSWR from "swr";
import { User, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fetcher } from "@/lib/api/fetcher";
import Link from "next/link";

interface ProfileResponse {
  hasProfile: boolean;
  profile: {
    experienceLevel: string;
    capitalAmount: number;
    capitalFormatted: string;
    riskAppetite: string;
    tradingGoal: string;
  } | null;
  thresholds: {
    profileLabel: string;
    maxPositions: number;
    riskPctRiskOn: number;
    minRewardToRisk: number;
  };
  warnings: string[];
}

interface RiskResponse {
  summary: {
    equity: number;
    positionCount: number;
    nextTradeBudget: number;
    nextTradeRiskPct: number;
  };
}

export function ProfileSummary() {
  const { data, isLoading } = useSWR<ProfileResponse>("/api/profile", fetcher, {
    refreshInterval: 60_000,
    revalidateOnFocus: false,
  });
  const { data: risk } = useSWR<RiskResponse>("/api/risk", fetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: false,
  });

  if (isLoading) {
    return (
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Skeleton className="h-4 w-4" />
          <Skeleton className="h-4 w-24" />
        </div>
        <Skeleton className="h-5 w-48 mb-2" />
        <Skeleton className="h-4 w-36" />
      </Card>
    );
  }

  if (!data?.hasProfile) {
    return (
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <User className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Trader Profile
          </span>
        </div>
        <p className="text-sm text-muted-foreground mb-3">
          Set up your trading profile so the system adapts to your experience, capital, and risk tolerance.
        </p>
        <Link
          href="/chat"
          className="inline-flex items-center rounded-full border border-accent/40 bg-accent/5 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/10"
        >
          Set up profile
        </Link>
      </Card>
    );
  }

  const profile = data.profile!;
  const equity = risk?.summary?.equity;
  const deployed = equity != null && profile.capitalAmount > 0
    ? Math.round((equity / profile.capitalAmount) * 100)
    : null;

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <User className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Profile
        </span>
      </div>

      <p className="text-sm font-medium text-foreground">
        {data.thresholds.profileLabel}
      </p>

      <div className="mt-2 space-y-1.5 text-xs text-muted-foreground">
        {equity != null && (
          <div className="flex items-center justify-between">
            <span>Capital</span>
            <span className="font-medium tabular-nums text-foreground">
              ${equity.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              {deployed != null && (
                <span className="text-muted-foreground font-normal">
                  {" "}/ {profile.capitalFormatted}
                </span>
              )}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between">
          <span>Next trade risk</span>
          <span className="font-medium tabular-nums text-foreground">
            {risk?.summary?.nextTradeBudget != null
              ? `$${risk.summary.nextTradeBudget.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
              : `${(data.thresholds.riskPctRiskOn * 100).toFixed(2)}%`}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Max positions</span>
          <span className="font-medium tabular-nums text-foreground">
            {risk?.summary?.positionCount ?? 0} / {data.thresholds.maxPositions}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Min R:R</span>
          <span className="font-medium tabular-nums text-foreground">
            {data.thresholds.minRewardToRisk}:1
          </span>
        </div>
      </div>

      {data.warnings.length > 0 && (
        <div className="mt-3 space-y-1">
          {data.warnings.map((w, i) => (
            <div
              key={i}
              className="flex items-start gap-1.5 rounded-md bg-amber-500/5 px-2 py-1.5 text-xs text-amber-600 dark:text-amber-400"
            >
              <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
