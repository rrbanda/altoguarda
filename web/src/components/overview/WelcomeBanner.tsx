"use client";

import Link from "next/link";
import {
  Search,
  Eye,
  Newspaper,
  MessageSquare,
  ArrowRight,
  Sunrise,
  Sunset,
  Moon,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface QuickAction {
  label: string;
  description: string;
  href: string;
  icon: React.ElementType;
  color: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    label: "Run Scan",
    description: "Find today's setups",
    href: "/discover",
    icon: Search,
    color: "bg-accent/10 text-accent hover:bg-accent/20",
  },
  {
    label: "Watchlist",
    description: "Check buy points",
    href: "/watchlist",
    icon: Eye,
    color: "bg-profit/10 text-profit hover:bg-profit/20",
  },
  {
    label: "Briefings",
    description: "Read market update",
    href: "/briefings",
    icon: Newspaper,
    color: "bg-regime-moderate/10 text-regime-moderate hover:bg-regime-moderate/20",
  },
  {
    label: "Ask Agent",
    description: "Chat with Altoguarda",
    href: "/chat",
    icon: MessageSquare,
    color: "bg-purple-500/10 text-purple-500 hover:bg-purple-500/20",
  },
];

function getGreeting(): { text: string; icon: React.ElementType } {
  const hour = new Date().getHours();
  if (hour < 12) return { text: "Good morning", icon: Sunrise };
  if (hour < 17) return { text: "Good afternoon", icon: Sunset };
  return { text: "Good evening", icon: Moon };
}

function getMarketPhase(): {
  label: string;
  color: string;
  description: string;
} {
  const now = new Date();
  const day = now.getDay();
  const et = new Date(
    now.toLocaleString("en-US", { timeZone: "America/New_York" })
  );
  const hour = et.getHours();
  const min = et.getMinutes();
  const time = hour * 60 + min;

  if (day === 0 || day === 6)
    return {
      label: "Weekend",
      color: "text-muted-foreground bg-muted/60",
      description: "Markets closed",
    };
  if (time < 570)
    return {
      label: "Pre-Market",
      color: "text-regime-moderate bg-regime-moderate/10",
      description: "Opens at 9:30 AM ET",
    };
  if (time < 600)
    return {
      label: "Opening",
      color: "text-profit bg-profit/10",
      description: "Market opening — observe, don't chase",
    };
  if (time < 960)
    return {
      label: "Market Open",
      color: "text-profit bg-profit/10",
      description: "Regular trading hours",
    };
  if (time < 1200)
    return {
      label: "After Hours",
      color: "text-regime-cautious bg-regime-cautious/10",
      description: "Extended hours trading",
    };
  return {
    label: "Closed",
    color: "text-muted-foreground bg-muted/60",
    description: "Market closed for the day",
  };
}

interface WelcomeBannerProps {
  userName?: string | null;
  positionCount: number;
  pendingCount: number;
  unreadAlerts: number;
}

export function WelcomeBanner({
  userName,
  positionCount,
  pendingCount,
  unreadAlerts,
}: WelcomeBannerProps) {
  const greeting = getGreeting();
  const GreetingIcon = greeting.icon;
  const market = getMarketPhase();
  const firstName = userName?.split(" ")[0];

  return (
    <div className="space-y-4">
      {/* Greeting + Market Status */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-accent/10 p-2.5">
            <GreetingIcon className="h-5 w-5 text-accent" />
          </div>
          <div>
            <h1 className="text-xl font-bold sm:text-2xl">
              {greeting.text}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold",
                  market.color
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current animate-soft-pulse" />
                {market.label}
              </span>
              <span className="text-xs text-muted-foreground">
                {market.description}
              </span>
            </div>
          </div>
        </div>

        {/* Status pills */}
        <div className="flex items-center gap-2 flex-wrap">
          {positionCount > 0 && (
            <Link
              href="/positions"
              className="inline-flex items-center gap-1.5 rounded-lg bg-profit/10 px-3 py-1.5 text-xs font-medium text-profit transition-colors hover:bg-profit/20"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-profit" />
              {positionCount} open position{positionCount !== 1 ? "s" : ""}
            </Link>
          )}
          {pendingCount > 0 && (
            <Link
              href="/approvals"
              className="inline-flex items-center gap-1.5 rounded-lg bg-regime-moderate/10 px-3 py-1.5 text-xs font-medium text-regime-moderate transition-colors hover:bg-regime-moderate/20 animate-soft-pulse"
            >
              {pendingCount} pending approval{pendingCount !== 1 ? "s" : ""}
            </Link>
          )}
          {unreadAlerts > 0 && (
            <Link
              href="/alerts"
              className="inline-flex items-center gap-1.5 rounded-lg bg-loss/10 px-3 py-1.5 text-xs font-medium text-loss transition-colors hover:bg-loss/20"
            >
              {unreadAlerts} alert{unreadAlerts !== 1 ? "s" : ""}
            </Link>
          )}
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground">
            <Calendar className="h-3 w-3" />
            {new Date().toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.label}
              href={action.href}
              className={cn(
                "group flex items-center gap-2.5 rounded-xl border border-border/50 px-3 py-2 transition-all duration-200 hover:border-border hover:shadow-[var(--shadow-sm)]",
                action.color
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold leading-tight">{action.label}</p>
                <p className="text-[10px] opacity-60 leading-tight hidden sm:block">
                  {action.description}
                </p>
              </div>
              <ArrowRight className="ml-auto h-3 w-3 shrink-0 opacity-0 -translate-x-1 transition-all group-hover:opacity-60 group-hover:translate-x-0" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
