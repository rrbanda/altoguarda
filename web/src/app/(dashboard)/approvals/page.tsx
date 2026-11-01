"use client";

import { Shield } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function ApprovalsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Approvals</h1>
      <EmptyState
        icon={Shield}
        title="No pending approvals"
        description="This is the gateway between plan and execution. When you approve a trade proposal, the system verifies it hasn't drifted, then submits the bracket order to your broker."
        actionLabel="View Proposals"
        actionHref="/proposals"
        mood="success"
      />
    </div>
  );
}
