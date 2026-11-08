"use client";

import { useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Compass } from "lucide-react";
import { Header } from "@/components/shell/Header";
import { Sidebar } from "@/components/shell/Sidebar";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/utils";
import { useUnreadAlertCount } from "@/lib/hooks/use-alerts";
import { useHealth } from "@/lib/hooks/use-health";
import { useProposals } from "@/lib/hooks/use-proposals";
import { useSetupStatus } from "@/lib/hooks/use-setup-status";
import type { ServiceHealth } from "@/types/trading";

const SETUP_EXEMPT = new Set(["/", "/chat", "/settings"]);

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      "--shell-offset",
      sidebarCollapsed
        ? "var(--sidebar-collapsed-width)"
        : "var(--sidebar-width)"
    );
  }, [sidebarCollapsed]);

  const pathname = usePathname();
  const { isComplete: setupComplete, isLoading: setupLoading } = useSetupStatus();
  const { count: unreadAlerts } = useUnreadAlertCount();
  const { data: healthData } = useHealth();
  const { data: pendingData } = useProposals({ status: "PENDING" });
  const pendingProposals = pendingData?.proposals?.length ?? 0;

  // Map API health status to the ServiceHealth type the Header expects
  const systemHealth: ServiceHealth =
    healthData?.status === "UP"
      ? "HEALTHY"
      : healthData?.status === "DOWN"
        ? "DOWN"
        : healthData?.status === "DEGRADED"
          ? "DEGRADED"
          : "UNKNOWN";

  return (
    <>
      <CommandPalette />
      <Header systemHealth={systemHealth} unreadAlerts={unreadAlerts} />
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        unreadAlerts={unreadAlerts}
        pendingProposals={pendingProposals}
      />
      <main
        className={cn(
          "pt-[var(--header-height)] transition-[margin-left] duration-200 h-screen",
          sidebarCollapsed
            ? "ml-[var(--sidebar-collapsed-width)]"
            : "ml-[var(--sidebar-width)]"
        )}
      >
        <div className="box-border h-[calc(100vh-var(--header-height))] overflow-auto px-5 pb-3 pt-4">
          {!setupLoading && !setupComplete && !SETUP_EXEMPT.has(pathname) ? (
            <EmptyState
              icon={Compass}
              title="Complete Your Setup"
              description="Select a trading strategy to unlock this feature. Your strategy determines which stocks are scanned, how candidates are evaluated, and how positions are sized."
              mood="info"
              actionLabel="Set Up Strategy"
              actionHref="/"
            />
          ) : (
            children
          )}
        </div>
      </main>
    </>
  );
}
