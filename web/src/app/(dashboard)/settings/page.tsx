"use client";

import { useState, useCallback } from "react";
import * as Switch from "@radix-ui/react-switch";
import { Shield, Bell, Settings2, User, Target, Zap, TrendingUp, Check, Briefcase, AlertTriangle } from "lucide-react";
import useSWR, { useSWRConfig } from "swr";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAccount } from "@/lib/hooks/use-account";
import { fetcher } from "@/lib/api/fetcher";
import { STRATEGY_TEMPLATES, CUSTOM_TEMPLATE, getTemplateById } from "@/lib/strategy-templates";

interface TradingPlanResponse {
  id: string;
  name: string;
  symbols: string[];
  strategy: string;
  riskOverrides: Record<string, number>;
  notes: string | null;
}

interface ConfigResponse {
  current: {
    version: string;
    hash: string;
    config: Record<string, unknown>;
  };
  history: unknown[];
}

interface ModeResponse {
  mode: string;
  broker: string;
  accountId: string;
  serverControlled: boolean;
  message?: string;
}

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
    minSwingPrice: number;
    minAvgVolume50: number;
    earningsBlackoutDays: number;
    sepaPassThreshold: number;
    actionableScoreGate: number;
    rsCliff: number;
    maxAutoProposals: number;
    maxPositions: number;
    maxHeatNormal: number;
    maxHeatCautious: number;
    riskPctRiskOn: number;
    riskPctCautious: number;
    minRewardToRisk: number;
    maxDrawdownPct: number;
    dailyLossLimitPct: number;
  };
  warnings: string[];
}

type ExperienceLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
type RiskAppetite = "CONSERVATIVE" | "MODERATE" | "AGGRESSIVE";
type TradingGoal = "LEARN" | "GROW" | "INCOME" | "COMPOUND";

function SettingsRow({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between py-2.5 text-sm",
        className
      )}
    >
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

function ToggleRow({ label, checked }: { label: string; checked: boolean }) {
  return (
    <div className="flex items-center justify-between py-2.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Switch.Root
        checked={checked}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 cursor-default items-center rounded-full transition-colors",
          checked ? "bg-accent" : "bg-muted"
        )}
      >
        <Switch.Thumb
          className={cn(
            "pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
            checked ? "translate-x-[18px]" : "translate-x-0.5"
          )}
        />
      </Switch.Root>
    </div>
  );
}

function SettingsLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Skeleton className="h-4 w-4" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, j) => (
              <div key={j} className="flex items-center justify-between py-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const { data: accountData, error: accountError, isLoading: accountLoading } = useAccount();
  const { data: configData, error: configError, isLoading: configLoading } = useSWR<ConfigResponse>(
    "/api/settings/config",
    fetcher
  );
  const { data: modeData, error: modeError, isLoading: modeLoading } = useSWR<ModeResponse>(
    "/api/settings/mode",
    fetcher
  );
  const { data: planData, isLoading: planLoading } = useSWR<TradingPlanResponse>(
    "/api/settings/trading-plan",
    fetcher
  );
  const { data: profileData } = useSWR<ProfileResponse>(
    "/api/profile",
    fetcher
  );
  const { mutate } = useSWRConfig();

  const [symbolInput, setSymbolInput] = useState<string | null>(null);
  const [selectedStrategy, setSelectedStrategy] = useState<string | null>(null);
  const [planSaving, setPlanSaving] = useState(false);
  const [planSaved, setPlanSaved] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [profileExp, setProfileExp] = useState<ExperienceLevel | null>(null);
  const [profileCapital, setProfileCapital] = useState<string | null>(null);
  const [profileRisk, setProfileRisk] = useState<RiskAppetite | null>(null);
  const [profileGoal, setProfileGoal] = useState<TradingGoal | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const currentExp = profileExp ?? (profileData?.profile?.experienceLevel as ExperienceLevel) ?? "INTERMEDIATE";
  const currentCapital = profileCapital ?? (profileData?.profile?.capitalAmount?.toString() ?? "100000");
  const currentRisk = profileRisk ?? (profileData?.profile?.riskAppetite as RiskAppetite) ?? "MODERATE";
  const currentGoal = profileGoal ?? (profileData?.profile?.tradingGoal as TradingGoal) ?? "GROW";

  const profileDirty = profileExp !== null || profileCapital !== null || profileRisk !== null || profileGoal !== null;

  const saveProfile = useCallback(async () => {
    setProfileSaving(true);
    setProfileError(null);
    setProfileSaved(false);
    try {
      const capitalNum = parseFloat(currentCapital);
      if (isNaN(capitalNum) || capitalNum <= 0) {
        throw new Error("Capital must be a positive number");
      }
      const res = await fetch("/api/settings/trading-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          traderProfile: {
            experienceLevel: currentExp,
            capitalAmount: capitalNum,
            riskAppetite: currentRisk,
            tradingGoal: currentGoal,
            completedAt: new Date().toISOString(),
          },
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Failed (${res.status})`);
      }
      await Promise.all([
        mutate("/api/settings/trading-plan"),
        mutate("/api/profile"),
        mutate("/api/risk"),
      ]);
      setProfileExp(null);
      setProfileCapital(null);
      setProfileRisk(null);
      setProfileGoal(null);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2000);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setProfileSaving(false);
    }
  }, [currentExp, currentCapital, currentRisk, currentGoal, mutate]);

  const currentSymbolText =
    symbolInput ?? (planData?.symbols?.join(", ") ?? "");
  const currentStrategy = selectedStrategy ?? planData?.strategy ?? "MOMENTUM_BREAKOUT";

  const savePlan = useCallback(async () => {
    setPlanSaving(true);
    setPlanError(null);
    setPlanSaved(false);
    try {
      const symbols = currentSymbolText
        .split(/[,\s]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const template = getTemplateById(currentStrategy);
      const body: Record<string, unknown> = { symbols, strategy: currentStrategy };
      if (selectedStrategy && selectedStrategy !== planData?.strategy) {
        body.riskOverrides = template.riskPreset;
      }
      const res = await fetch("/api/settings/trading-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Failed (${res.status})`);
      }
      await mutate("/api/settings/trading-plan");
      if (selectedStrategy && selectedStrategy !== planData?.strategy) {
        mutate("/api/discover/candidates");
        mutate("/api/proposals");
        mutate("/api/discover/regime-strategy");
      }
      setSymbolInput(null);
      setSelectedStrategy(null);
      setPlanSaved(true);
      setTimeout(() => setPlanSaved(false), 2000);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setPlanSaving(false);
    }
  }, [currentSymbolText, currentStrategy, selectedStrategy, planData?.strategy, mutate]);

  const isLoading = accountLoading || configLoading || modeLoading || planLoading;
  const error = accountError || configError || modeError;

  if (isLoading) return <SettingsLoadingSkeleton />;

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Settings</h1>
        <EmptyState
          icon={Settings2}
          title="Failed to load settings"
          description={error.message || "An error occurred while fetching settings."}
        />
      </div>
    );
  }

  const broker = modeData?.broker ?? accountData?.broker ?? "IBKR";
  const accountId = modeData?.accountId ?? accountData?.accountId ?? "\u2014";
  const mode = modeData?.mode ?? accountData?.mode ?? "PAPER";
  const lastUpdated = accountData?.lastUpdated;

  const config = configData?.current?.config ?? {};
  const configVersion = configData?.current?.version ?? "unknown";

  const maxPositions = config.maxPositions ?? config.max_positions ?? "\u2014";
  const maxHeatNormal = config.maxHeatNormal ?? config.max_heat_normal ?? "\u2014";
  const maxHeatCautious = config.maxHeatCautious ?? config.max_heat_cautious ?? "\u2014";
  const dailyLossLimit = config.dailyLossLimit ?? config.daily_loss_limit ?? "\u2014";
  const maxDrawdown = config.maxDrawdown ?? config.max_drawdown ?? "\u2014";
  const defaultRiskPerTrade = config.defaultRiskPerTrade ?? config.default_risk_per_trade ?? "\u2014";

  const formatConfigPct = (val: unknown): string => {
    if (val == null || val === "\u2014") return "\u2014";
    const n = typeof val === "number" ? val : parseFloat(String(val));
    if (isNaN(n)) return String(val);
    return `${n}%`;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      {/* Account section */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <User className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Account
          </h2>
        </div>
        <div className="divide-y divide-border">
          <SettingsRow label="Broker" value={String(broker).toUpperCase()} />
          <SettingsRow label="Account ID" value={accountId} />
          <SettingsRow
            label="Mode"
            value={
              <span className={cn(
                "rounded-full px-2 py-0.5 text-xs font-semibold",
                mode === "PAPER"
                  ? "bg-blue-500/10 text-blue-500"
                  : "bg-red-500/10 text-red-500"
              )}>
                {mode}
              </span>
            }
          />
          {lastUpdated && (
            <SettingsRow
              label="Last Reconciled"
              value={<TimeAgo timestamp={lastUpdated} />}
            />
          )}
        </div>
      </Card>

      {/* Trader Profile */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <User className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Trader Profile
          </h2>
        </div>
        <div className="space-y-5">
          <div>
            <label className="mb-2 block text-sm text-muted-foreground">Experience Level</label>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setProfileExp(lvl)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm font-medium transition-all",
                    currentExp === lvl
                      ? "border-accent bg-accent/5 text-foreground"
                      : "border-border text-muted-foreground hover:border-accent/40"
                  )}
                >
                  {lvl === "BEGINNER" ? "Beginner" : lvl === "INTERMEDIATE" ? "Intermediate" : "Advanced"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-muted-foreground">Account Capital ($)</label>
            <input
              type="number"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono placeholder:text-muted-foreground/50 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              placeholder="100000"
              value={currentCapital}
              onChange={(e) => setProfileCapital(e.target.value)}
              min={0}
              step={1000}
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-muted-foreground">Risk Appetite</label>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["CONSERVATIVE", "MODERATE", "AGGRESSIVE"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setProfileRisk(r)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm font-medium transition-all",
                    currentRisk === r
                      ? "border-accent bg-accent/5 text-foreground"
                      : "border-border text-muted-foreground hover:border-accent/40"
                  )}
                >
                  {r === "CONSERVATIVE" ? "Conservative" : r === "MODERATE" ? "Moderate" : "Aggressive"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm text-muted-foreground">Trading Goal</label>
            <div className="grid gap-2 sm:grid-cols-4">
              {(["LEARN", "GROW", "INCOME", "COMPOUND"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setProfileGoal(g)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm font-medium transition-all",
                    currentGoal === g
                      ? "border-accent bg-accent/5 text-foreground"
                      : "border-border text-muted-foreground hover:border-accent/40"
                  )}
                >
                  {g.charAt(0) + g.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {profileData && profileData.warnings.length > 0 && (
            <div className="space-y-1.5">
              {profileData.warnings.map((w, i) => (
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

          {profileData && (
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Active Thresholds
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
                <div className="flex justify-between"><span className="text-muted-foreground">Min swing price</span><span className="font-medium">${profileData.thresholds.minSwingPrice}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Max positions</span><span className="font-medium">{profileData.thresholds.maxPositions}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">SEPA pass gate</span><span className="font-medium">{profileData.thresholds.sepaPassThreshold}/8</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Earnings blackout</span><span className="font-medium">{profileData.thresholds.earningsBlackoutDays}d</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Risk per trade</span><span className="font-medium">{(profileData.thresholds.riskPctRiskOn * 100).toFixed(2)}%</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Min R:R</span><span className="font-medium">{profileData.thresholds.minRewardToRisk}:1</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Max drawdown</span><span className="font-medium">{profileData.thresholds.maxDrawdownPct}%</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">RS cliff</span><span className="font-medium">{profileData.thresholds.rsCliff}</span></div>
              </div>
            </div>
          )}

          {profileError && (
            <p className="text-sm text-red-500">{profileError}</p>
          )}
          <div className="flex items-center gap-3">
            <button
              onClick={saveProfile}
              disabled={profileSaving || !profileDirty}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-medium transition-colors",
                profileSaved
                  ? "bg-green-500/10 text-green-500"
                  : "bg-accent text-accent-foreground hover:bg-accent/90",
                (profileSaving || !profileDirty) && "cursor-not-allowed opacity-50",
              )}
            >
              {profileSaving ? "Saving…" : profileSaved ? "Saved" : "Save Profile"}
            </button>
          </div>
        </div>
      </Card>

      {/* Trading Plan */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <Target className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Trading Plan
          </h2>
        </div>
        <div className="space-y-5">
          {/* Strategy selector */}
          <div>
            <label className="mb-2 block text-sm text-muted-foreground">
              Strategy
            </label>
            <div className="grid gap-2 sm:grid-cols-4">
              {[...STRATEGY_TEMPLATES, CUSTOM_TEMPLATE].map((t) => {
                const isActive = currentStrategy === t.id;
                const Icon = t.id === "CUSTOM" ? Briefcase : t.icon === "Zap" ? Zap : t.icon === "TrendingUp" ? TrendingUp : Shield;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedStrategy(t.id)}
                    className={cn(
                      "group flex flex-col items-start rounded-lg border p-3 text-left transition-all",
                      isActive
                        ? "border-accent bg-accent/5"
                        : "border-border hover:border-accent/40",
                    )}
                  >
                    <div className="mb-1.5 flex w-full items-center justify-between">
                      <Icon className={cn("h-4 w-4", isActive ? "text-accent" : "text-muted-foreground")} />
                      {isActive && (
                        <div className="flex h-4 w-4 items-center justify-center rounded-full bg-accent">
                          <Check className="h-2.5 w-2.5 text-accent-foreground" />
                        </div>
                      )}
                    </div>
                    <div className={cn("text-xs font-semibold", isActive ? "text-foreground" : "text-foreground/80")}>
                      {t.name}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {t.tagline}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Symbols */}
          <div>
            <label className="mb-1.5 block text-sm text-muted-foreground">
              Symbols (comma-separated)
            </label>
            <textarea
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono placeholder:text-muted-foreground/50 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              rows={3}
              placeholder="AAPL, NVDA, MSFT, QQQ, SPY"
              value={currentSymbolText}
              onChange={(e) => setSymbolInput(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {currentSymbolText
                .split(/[,\s]+/)
                .filter(Boolean).length}{" "}
              symbols · max 50
            </p>
          </div>

          {planError && (
            <p className="text-sm text-red-500">{planError}</p>
          )}
          <div className="flex items-center gap-3">
            <button
              onClick={savePlan}
              disabled={planSaving || (symbolInput === null && selectedStrategy === null)}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-medium transition-colors",
                planSaved
                  ? "bg-green-500/10 text-green-500"
                  : "bg-accent text-accent-foreground hover:bg-accent/90",
                (planSaving || (symbolInput === null && selectedStrategy === null)) && "cursor-not-allowed opacity-50",
              )}
            >
              {planSaving ? "Saving…" : planSaved ? "Saved" : "Save Plan"}
            </button>
          </div>
        </div>
      </Card>

      {/* Strategy section */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <Shield className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Strategy
          </h2>
        </div>
        <div className="divide-y divide-border">
          <SettingsRow label="Max positions" value={String(maxPositions)} />
          <SettingsRow label="Max heat (RISK_ON)" value={formatConfigPct(maxHeatNormal)} />
          <SettingsRow label="Max heat (MODERATE)" value={formatConfigPct(maxHeatCautious)} />
          <SettingsRow label="Daily loss limit" value={formatConfigPct(dailyLossLimit)} />
          <SettingsRow label="Max drawdown" value={formatConfigPct(maxDrawdown)} />
          <SettingsRow label="Default risk per trade" value={formatConfigPct(defaultRiskPerTrade)} />
          <SettingsRow
            label="Strategy version"
            value={
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono">
                {configVersion}
              </span>
            }
          />
        </div>
      </Card>

      {/* Notification preferences */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <Bell className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Notification Preferences
          </h2>
        </div>
        <div className="divide-y divide-border">
          <ToggleRow label="Trade alerts" checked={true} />
          <ToggleRow label="Risk warnings" checked={true} />
          <ToggleRow label="System alerts" checked={true} />
          <SettingsRow
            label="Quiet hours"
            value={
              <span className="flex items-center gap-1.5">
                <Settings2 className="h-3 w-3 text-muted-foreground" />
                9 PM – 7 AM
              </span>
            }
          />
        </div>
      </Card>
    </div>
  );
}
