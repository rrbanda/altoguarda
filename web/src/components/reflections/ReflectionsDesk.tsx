"use client";

import { useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Brain } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Card } from "@/components/ui/Card";
import {
  useReflections,
  useSettlementStats,
  useTriggerSettlement,
  type TradeReflection,
} from "@/lib/hooks/use-reflections";
import { ReflectionsCommandBar } from "./ReflectionsCommandBar";
import { ReflectionsRail } from "./ReflectionsRail";
import { ReflectionsStage } from "./ReflectionsStage";
import { ReflectionsActionBar } from "./ReflectionsActionBar";
import { ReflectionsEmptyState } from "./ReflectionsEmptyState";
import type { ThesisFilter, StatusFilter } from "./helpers";

function ReflectionsDeskInner() {
  const searchParams = useSearchParams();
  const initialSymbol = searchParams.get("symbol") ?? "";

  const { data, error, isLoading } = useReflections({ limit: 100 });
  const { data: stats, isLoading: statsLoading } = useSettlementStats();
  const { trigger: triggerSettlement, isMutating: isSettling } =
    useTriggerSettlement();

  const [thesisFilter, setThesisFilter] = useState<ThesisFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [symbolFilter, setSymbolFilter] = useState(initialSymbol);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedSetup, setSelectedSetup] = useState<string | null>(null);
  const [stageView, setStageView] = useState<"dashboard" | "timeline">(
    "dashboard"
  );

  const handleSettlement = useCallback(() => {
    triggerSettlement();
  }, [triggerSettlement]);

  if (isLoading || statsLoading) return <DeskSkeleton />;

  const reflections = data?.reflections ?? [];

  if (error) {
    return (
      <div className="reflections-desk">
        <div className="reflections-atmosphere" />
        <div className="flex items-center justify-center flex-1">
          <EmptyState
            icon={Brain}
            title="Failed to load reflections"
            description={error.message || "An error occurred."}
          />
        </div>
      </div>
    );
  }

  if (reflections.length === 0 && (!stats || stats.total === 0)) {
    return <ReflectionsEmptyState />;
  }

  // Apply filters
  let filtered = reflections;
  if (statusFilter !== "ALL") {
    filtered = filtered.filter((r) => r.status === statusFilter);
  }
  if (thesisFilter !== "ALL") {
    filtered = filtered.filter(
      (r) => r.thesisOutcome?.toUpperCase() === thesisFilter
    );
  }
  if (symbolFilter) {
    filtered = filtered.filter((r) =>
      r.symbol.includes(symbolFilter.toUpperCase())
    );
  }
  if (selectedSetup) {
    filtered = filtered.filter((r) => r.setupType === selectedSetup);
  }

  const lastSettledAt = reflections.find(
    (r) => r.status === "SETTLED" && r.settledAt
  )?.settledAt;

  return (
    <div className="reflections-desk">
      <div className="reflections-atmosphere" />

      <ReflectionsCommandBar
        stats={stats}
        thesisFilter={thesisFilter}
        setThesisFilter={setThesisFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        symbolFilter={symbolFilter}
        setSymbolFilter={setSymbolFilter}
        stageView={stageView}
        onViewChange={setStageView}
        onSettlement={handleSettlement}
        isSettling={isSettling}
        pendingCount={stats?.pending ?? 0}
        failedCount={stats?.failed ?? 0}
      />

      <div className="reflections-desk__body">
        <div className="reflections-desk__rail">
          <ReflectionsRail
            stats={stats}
            selectedSetup={selectedSetup}
            onSetupClick={setSelectedSetup}
          />
        </div>
        <div className="reflections-desk__stage">
          <ReflectionsStage
            reflections={filtered}
            stats={stats}
            selectedId={selectedId}
            onSelect={setSelectedId}
            setupFilter={selectedSetup}
            stageView={stageView}
          />
        </div>
      </div>

      <ReflectionsActionBar
        lastSettledAt={lastSettledAt}
      />
    </div>
  );
}

function DeskSkeleton() {
  return (
    <div className="reflections-desk">
      <div className="reflections-atmosphere" />
      <div className="reflections-command-bar">
        <Skeleton className="h-4 w-32" />
        <div className="flex-1" />
        <Skeleton className="h-4 w-20" />
      </div>
      <div className="reflections-desk__body">
        <div className="reflections-desk__rail">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="reflections-metric" style={{ minHeight: 80 }}>
              <div
                className="reflections-metric__label"
                style={{
                  width: "60%",
                  height: 10,
                  background: "var(--border)",
                  borderRadius: 4,
                  opacity: 0.4,
                }}
              />
              <div
                className="reflections-metric__value"
                style={{
                  width: "40%",
                  height: 18,
                  marginTop: 8,
                  background: "var(--border)",
                  borderRadius: 4,
                  opacity: 0.3,
                }}
              />
            </div>
          ))}
        </div>
        <div className="reflections-desk__stage" />
      </div>
      <div className="reflections-action-bar">
        <Skeleton className="h-4 w-24" />
      </div>
    </div>
  );
}

export function ReflectionsDesk() {
  return (
    <Suspense fallback={<DeskSkeleton />}>
      <ReflectionsDeskInner />
    </Suspense>
  );
}
