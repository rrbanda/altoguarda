"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Search,
  Microscope,
  Eye,
  FileText,
  ShieldCheck,
  ClipboardList,
  Wallet,
  BarChart3,
  BookOpen,
  Brain,
  ShieldAlert,
  Activity,
  Bell,
  Newspaper,
  ScrollText,
  Settings,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/Tooltip";

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  badge?: number;
  separator?: boolean;
}

const navItems: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Discover", href: "/discover", icon: Search },
  { label: "Analysis", href: "/analysis", icon: Microscope },
  { label: "Watchlist", href: "/watchlist", icon: Eye },
  { label: "Proposals", href: "/proposals", icon: FileText },
  { label: "Approvals", href: "/approvals", icon: ShieldCheck },
  { label: "Orders", href: "/orders", icon: ClipboardList },
  { label: "Positions", href: "/positions", icon: Wallet },
  { label: "Performance", href: "/performance", icon: BarChart3 },
  { label: "Journal", href: "/journal", icon: BookOpen },
  { label: "Reflections", href: "/reflections", icon: Brain },
  { label: "Risk", href: "/risk", icon: ShieldAlert },
  { label: "Health", href: "/health", icon: Activity, separator: true },
  { label: "Alerts", href: "/alerts", icon: Bell },
  { label: "Briefings", href: "/briefings", icon: Newspaper },
  { label: "Audit Trail", href: "/audit", icon: ScrollText },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  pendingApprovals?: number;
  unreadAlerts?: number;
}

export function Sidebar({
  collapsed,
  onToggle,
  pendingApprovals = 0,
  unreadAlerts = 0,
}: SidebarProps) {
  const pathname = usePathname();

  const getBadge = (href: string): number | undefined => {
    if (href === "/approvals" && pendingApprovals > 0) return pendingApprovals;
    if (href === "/alerts" && unreadAlerts > 0) return unreadAlerts;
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
      <nav className="flex-1 overflow-y-auto scrollbar-auto py-3" aria-label="Main navigation">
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
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200",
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
                  <div className="my-3 mx-3 border-t border-border" />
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

      {/* Agent chat shortcut */}
      <div className="border-t border-border p-2">
        <Link
          href="/chat"
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-all duration-200 hover:bg-accent/10 hover:text-accent"
          title={collapsed ? "Agent Chat" : undefined}
        >
          <MessageSquare className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Agent Chat</span>}
        </Link>
      </div>

      {/* Collapse toggle */}
      <div className="border-t border-border p-2">
        <button
          onClick={onToggle}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted-foreground transition-all duration-200 hover:bg-muted/60 hover:text-foreground active:scale-[0.98]"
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
