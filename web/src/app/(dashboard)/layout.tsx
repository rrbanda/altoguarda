"use client";

import { useState } from "react";
import { Header } from "@/components/shell/Header";
import { Sidebar } from "@/components/shell/Sidebar";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { cn } from "@/lib/utils";
import { useUnreadAlertCount } from "@/lib/hooks/use-alerts";
import { useHealth } from "@/lib/hooks/use-health";
import { useProposals } from "@/lib/hooks/use-proposals";
import type { ServiceHealth } from "@/types/trading";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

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
          {children}
        </div>
      </main>
    </>
  );
}
