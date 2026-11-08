"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Bot,
  Search,
  Microscope,
  Eye,
  FileText,
  ClipboardList,
  Wallet,
  BarChart3,
  Brain,
  ShieldAlert,
  Activity,
  Bell,
  Newspaper,
  ScrollText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Workflow,
  Zap,
  TrendingUp,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/Tooltip";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

const STRATEGY_ICONS: Record<string, typeof Zap> = { Zap, TrendingUp, Shield };
const REGIME_DOTS: Record<string, string> = {
  RISK_ON: "bg-emerald-400",
  MODERATE: "bg-blue-400",
  CAUTIOUS: "bg-amber-400",
  OFF: "bg-red-400",
};

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  badge?: number;
  separator?: boolean;
}

// Ordered by the trading workflow: Find → Evaluate → Decide → Execute → Manage → Review
const navItems: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Agent", href: "/chat", icon: Bot },
  // Find & evaluate
  { label: "Discover", href: "/discover", icon: Search, separator: true },
  { label: "Analysis", href: "/analysis", icon: Microscope },
  { label: "Watchlist", href: "/watchlist", icon: Eye },
  // Decide & execute
  { label: "Proposals", href: "/proposals", icon: FileText, separator: true },
  { label: "Orders", href: "/orders", icon: ClipboardList },
  // Manage
  { label: "Positions", href: "/positions", icon: Wallet, separator: true },
  { label: "Risk", href: "/risk", icon: ShieldAlert },
  { label: "Alerts", href: "/alerts", icon: Bell },
  // Review & learn
  { label: "Performance", href: "/performance", icon: BarChart3, separator: true },
  { label: "Reflections", href: "/reflections", icon: Brain },
  { label: "Briefings", href: "/briefings", icon: Newspaper },
  // System
  { label: "Pipeline", href: "/pipeline", icon: Workflow, separator: true },
  { label: "Health", href: "/health", icon: Activity },
  { label: "Audit Trail", href: "/audit", icon: ScrollText },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  unreadAlerts?: number;
  pendingProposals?: number;
}

export function Sidebar({
  collapsed,
  onToggle,
  unreadAlerts = 0,
  pendingProposals = 0,
}: SidebarProps) {
  const pathname = usePathname();

  const getBadge = (href: string): number | undefined => {
    if (href === "/alerts" && unreadAlerts > 0) return unreadAlerts;
    if (href === "/chat" && pendingProposals > 0) return pendingProposals;
    return undefined;
  };

  return (
    <aside
      className={cn(
        "fixed left-0 top-[var(--header-height)] bottom-0 z-30 flex flex-col border-r border-[var(--glass-border)] bg-[var(--bg-glass)] backdrop-blur-xl transition-[width] duration-300 ease-out",
        collapsed
          ? "w-[var(--sidebar-collapsed-width)]"
          : "w-[var(--sidebar-width)]"
      )}
    >
      <nav className="flex-1 overflow-y-auto scrollbar-auto py-2" aria-label="Main navigation">
        <ul className="space-y-0.5 px-2">
          {navItems.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const badge = getBadge(item.href);
            const Icon = item.icon;

            const linkContent = (
              <Link
                href={item.href}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-[7px] text-sm font-medium transition-all duration-200",
                  isActive
                    ? "bg-accent/10 text-accent"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                {/* Active indicator bar */}
                {isActive && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-accent shadow-[0_0_8px_var(--accent)]" />
                )}

                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform duration-200",
                    !isActive && "group-hover:scale-110"
                  )}
                />
                {!collapsed && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {badge !== undefined && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground shadow-sm">
                        {badge}
                      </span>
                    )}
                  </>
                )}
              </Link>
            );

            return (
              <li key={item.href}>
                {item.separator && (
                  <div className="my-1.5 mx-3 border-t border-border" />
                )}
                {collapsed ? (
                  <Tooltip content={item.label} side="right">
                    {linkContent}
                  </Tooltip>
                ) : (
                  linkContent
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <StrategyIndicator collapsed={collapsed} />

      {/* Collapse toggle */}
      <div className="border-t border-border p-2">
        <button
          onClick={onToggle}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-[7px] text-sm text-muted-foreground transition-all duration-200 hover:bg-muted/60 hover:text-foreground active:scale-[0.98]"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <>
              <PanelLeftClose className="h-4 w-4" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}

function StrategyIndicator({ collapsed }: { collapsed: boolean }) {
  const { data, isLoading } = useRegimeStrategy();
  if (isLoading) return null;

  const hasStrategy = !!data?.strategyName;
  const Icon = STRATEGY_ICONS[data?.strategyIcon ?? ""] ?? TrendingUp;
  const dot = hasStrategy
    ? (REGIME_DOTS[data!.regime] ?? REGIME_DOTS.MODERATE)
    : "bg-amber-400";

  if (collapsed) {
    return (
      <div className="border-t border-border p-2">
        <Tooltip
          content={
            hasStrategy
              ? `${data!.strategyName} · ${data!.regime.replace("_", " ")}`
              : "Setup required"
          }
          side="right"
        >
          <Link
            href={hasStrategy ? "/discover" : "/"}
            className="relative flex items-center justify-center rounded-xl px-3 py-[7px]"
          >
            <Icon className={cn("h-4 w-4", hasStrategy ? "text-muted-foreground" : "text-amber-400")} />
            <span className={cn("absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full", dot)} />
          </Link>
        </Tooltip>
      </div>
    );
  }

  if (!hasStrategy) {
    return (
      <div className="border-t border-border px-3 py-2">
        <Link href="/" className="flex items-center gap-2 text-xs text-amber-400 hover:text-amber-300 transition-colors">
          <TrendingUp className="h-3.5 w-3.5" />
          <span className="truncate font-medium">Set up strategy</span>
          <span className={cn("ml-auto h-2 w-2 rounded-full shrink-0 animate-soft-pulse", dot)} />
        </Link>
      </div>
    );
  }

  return (
    <div className="border-t border-border px-3 py-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        <span className="truncate font-medium">{data!.strategyName}</span>
        <span className={cn("ml-auto h-2 w-2 rounded-full shrink-0", dot)} />
      </div>
    </div>
  );
}
