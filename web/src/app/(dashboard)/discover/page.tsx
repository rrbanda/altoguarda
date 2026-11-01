"use client";

import { Radar } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function DiscoverPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Discovery</h1>
        <p className="text-sm text-muted-foreground">
          AI-powered market scans and setup detection
        </p>
      </div>

      <EmptyState
        icon={Radar}
        title="Agent scanning not connected"
        description="Discovery requires the Hermes agent to scan for VCP, pullback, and breakout setups. Connect the agent via the Chat page to run market scans."
        actionLabel="Open Agent Chat"
        actionHref="/chat"
      />
    </div>
  );
}
