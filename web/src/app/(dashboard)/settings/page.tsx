"use client";

import * as Switch from "@radix-ui/react-switch";
import { Shield, Bell, Settings2, User } from "lucide-react";
import useSWR from "swr";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAccount } from "@/lib/hooks/use-account";
import { fetcher } from "@/lib/api/fetcher";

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

  const isLoading = accountLoading || configLoading || modeLoading;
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
