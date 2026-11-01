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
        description="When you approve a trade proposal, it will appear here until executed."
        actionLabel="View Proposals"
        actionHref="/proposals"
      />
    </div>
  );
}
