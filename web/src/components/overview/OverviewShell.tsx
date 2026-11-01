"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  Wallet,
  ClipboardList,
  ShieldAlert,
  BarChart3,
  Radio,
} from "lucide-react";

const TABS = [
  { id: "portfolio", label: "Portfolio", icon: Wallet },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "risk", label: "Risk", icon: ShieldAlert },
  { id: "market", label: "Market", icon: BarChart3 },
  { id: "activity", label: "Activity", icon: Radio },
] as const;

export type OverviewTabId = (typeof TABS)[number]["id"];

interface OverviewShellProps {
  badges?: Partial<Record<OverviewTabId, number>>;
  children: (activeTab: OverviewTabId) => React.ReactNode;
}

export function OverviewShell({ badges = {}, children }: OverviewShellProps) {
  const [activeTab, setActiveTab] = useState<OverviewTabId>("portfolio");

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Tab bar */}
      <div className="flex items-center gap-1 px-4 h-11 border-b border-border bg-card/30 backdrop-blur-sm shrink-0">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const badge = badges[tab.id];

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200",
                isActive
                  ? "bg-card text-foreground shadow-[var(--shadow-sm)] border border-border"
                  : "text-muted-foreground hover:text-foreground hover:bg-card/50"
              )}
            >
              <Icon className={cn("h-3.5 w-3.5", isActive && "text-accent")} />
              <span className="hidden sm:inline">{tab.label}</span>
              {badge !== undefined && badge > 0 && (
                <span
                  className={cn(
                    "inline-flex h-4 min-w-4 items-center justify-center rounded-full text-[9px] font-bold leading-none",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content — fills remaining viewport */}
      <div className="flex-1 overflow-hidden animate-fade-up" key={activeTab}>
        {children(activeTab)}
      </div>
    </div>
  );
}
