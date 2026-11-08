"use client";

import { useEffect, useMemo, useState } from "react";
import { mutate as globalMutate } from "swr";
import { Radar } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { useMarketRegime } from "@/lib/hooks/use-market-regime";
import { useScanStream } from "@/lib/hooks/use-scan-stream";
import {
  useDiscoverPipeline,
  usePromoteCandidate,
  useDemoteCandidate,
  useRejectCandidate,
} from "@/lib/hooks/use-discover-pipeline";
import { LiveScanProgress } from "./LiveScanProgress";
import { RejectReasonModal } from "./RejectReasonModal";
import { DiscoverCommandBar } from "./DiscoverCommandBar";
import { PipelineRail } from "./PipelineRail";
import { MainStage } from "./MainStage";
import { RegimeBanner } from "./RegimeBanner";
import { StrategyHeader } from "./StrategyHeader";
import { StrategySwitchPanel } from "./StrategySwitchPanel";

export function DiscoverDesk() {
  const { regime, isLoading: regimeLoading } = useMarketRegime();
  const { watchlist, onDeck, actionable, counts, isLoading, error, mutate } =
    useDiscoverPipeline();
  const { trigger: triggerPromote } = usePromoteCandidate();
  const { trigger: triggerDemote } = useDemoteCandidate();
  const { trigger: triggerReject } = useRejectCandidate();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<{ id: number; symbol: string } | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [lastPipelineAdded, setLastPipelineAdded] = useState(0);

  const scan = useScanStream(scanId);
  const refreshing = preparing || Boolean(scanId && !scan.isComplete);
  const totalActive = counts.WATCHLIST + counts.ON_DECK + counts.ACTIONABLE;

  const selectedCandidate = useMemo(() => {
    if (selectedId == null) return null;
    return (
      actionable.find((c) => c.id === selectedId) ??
      onDeck.find((c) => c.id === selectedId) ??
      watchlist.find((c) => c.id === selectedId) ??
      null
    );
  }, [selectedId, watchlist, onDeck, actionable]);

  // Escape to deselect
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Refresh board when scan lands new names
  useEffect(() => {
    if (!scanId || scan.pipelineAdded <= 0) return;
    if (scan.pipelineAdded === lastPipelineAdded) return;
    setLastPipelineAdded(scan.pipelineAdded);
    void mutate();
  }, [scanId, scan.pipelineAdded, lastPipelineAdded, mutate]);

  useEffect(() => {
    if (!scanId || !scan.isComplete) return;
    void mutate();
    if (scan.lastCompleteSummary) setLastSummary(scan.lastCompleteSummary);
    const t = setTimeout(() => {
      setScanId(null);
      setPreparing(false);
      setLastPipelineAdded(0);
    }, scan.error ? 5000 : 3500);
    return () => clearTimeout(t);
  }, [scanId, scan.isComplete, scan.error, scan.lastCompleteSummary, mutate]);

  async function handleStrategySwitch(strategyId: string) {
    const resp = await fetch("/api/settings/trading-plan", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ strategy: strategyId }),
    });
    if (!resp.ok) throw new Error("Failed to switch strategy");
    void mutate();
    void globalMutate("/api/discover/regime-strategy");
    void globalMutate("/api/proposals");
    void globalMutate("/api/settings/trading-plan");
  }

  async function handleRefresh() {
    if (refreshing) return;
    setPreparing(true);
    setStartError(null);
    setScanId(null);
    setLastPipelineAdded(0);
    scan.reset();

    try {
      const resp = await fetch("/api/discover/scan", { method: "POST" });
      const data = await resp.json();

      if (resp.status === 409 && data.scanId) {
        setScanId(data.scanId);
        setPreparing(false);
        return;
      }
      if (!resp.ok) {
        setStartError(data.error || "Scan failed to start");
        setPreparing(false);
        setTimeout(() => setStartError(null), 5000);
        return;
      }
      if (data.status === "NO_TRADE") {
        setStartError(data.message || "No trade — regime OFF");
        setPreparing(false);
        setTimeout(() => setStartError(null), 5000);
        return;
      }
      if (!data.scanId) {
        setStartError("Scan started but no scanId returned");
        setPreparing(false);
        setTimeout(() => setStartError(null), 5000);
        return;
      }

      setScanId(data.scanId);
      setPreparing(false);
    } catch {
      setStartError("Failed to start scan");
      setPreparing(false);
      setTimeout(() => setStartError(null), 5000);
    }
  }

  async function handleCancelScan() {
    try {
      await fetch("/api/discover/scan", { method: "DELETE" });
    } catch { /* ignore */ }
    setScanId(null);
    setPreparing(false);
    setLastPipelineAdded(0);
    scan.reset();
    void mutate();
  }

  async function handlePromote(id: number) {
    try {
      await triggerPromote({ id });
    } catch (err) {
      console.warn("[discover] promote:", err instanceof Error ? err.message : err);
    }
    void mutate();
    void globalMutate("/api/discover/suggestions");
  }

  async function handleDemote(id: number) {
    try {
      await triggerDemote({ id });
    } catch (err) {
      console.warn("[discover] demote:", err instanceof Error ? err.message : err);
    }
    void mutate();
    void globalMutate("/api/discover/suggestions");
  }

  function requestReject(id: number) {
    const c =
      actionable.find((x) => x.id === id) ??
      onDeck.find((x) => x.id === id) ??
      watchlist.find((x) => x.id === id) ??
      null;
    if (c) setRejectTarget({ id: c.id, symbol: c.symbol });
  }

  async function confirmReject(reason: string) {
    if (!rejectTarget) return;
    await triggerReject({ id: rejectTarget.id, reason });
    if (selectedId === rejectTarget.id) setSelectedId(null);
    setRejectTarget(null);
    void mutate();
  }

  // Loading skeleton
  if ((isLoading || regimeLoading) && totalActive === 0 && !regime) {
    return (
      <div className="discover-desk">
        <div className="discover-command-bar" />
        <div className="discover-desk__body">
          <div className="discover-desk__rail">
            <div className="h-full animate-shimmer bg-muted/20" />
          </div>
          <div className="discover-desk__stage">
            <div className="h-full animate-shimmer bg-muted/10" />
          </div>
        </div>
      </div>
    );
  }

  if (error && totalActive === 0) {
    return (
      <EmptyState
        icon={Radar}
        title="Failed to load pipeline"
        description={error.message ?? "Unexpected error"}
      />
    );
  }

  const scanElement = (preparing || scanId || startError) ? (
    <LiveScanProgress
      scan={
        startError
          ? { ...scan, error: startError, isComplete: true, phaseMessage: startError }
          : scan
      }
      regime={regime}
      preparing={preparing && !scanId}
      onCancel={refreshing ? handleCancelScan : undefined}
    />
  ) : !refreshing && !scanId && lastSummary ? (
    <div className="mx-3 mt-2 flex items-center justify-between gap-3 rounded-lg border border-profit/20 bg-profit/[0.04] px-3 py-2 text-xs">
      <span className="text-foreground/90">{lastSummary}</span>
      <button type="button" onClick={() => setLastSummary(null)}
        className="text-muted-foreground hover:text-foreground">
        Dismiss
      </button>
    </div>
  ) : null;

  const promoteForSelected = selectedCandidate && (selectedCandidate.stage === "WATCHLIST" || selectedCandidate.stage === "ON_DECK")
    ? (id?: number) => handlePromote(id ?? selectedCandidate.id) : undefined;
  const demoteForSelected = selectedCandidate && (selectedCandidate.stage === "ON_DECK" || selectedCandidate.stage === "ACTIONABLE")
    ? () => handleDemote(selectedCandidate.id) : undefined;
  const rejectForSelected = selectedCandidate
    ? () => requestReject(selectedCandidate.id) : undefined;

  return (
    <div className="discover-desk">
      <div className="discover-atmosphere" />

      <div className="px-4 pt-2">
        <StrategyHeader
          switchOpen={switchOpen}
          onToggleSwitch={() => setSwitchOpen(!switchOpen)}
        />

        {switchOpen && (
          <StrategySwitchPanel
            candidates={[...watchlist, ...onDeck, ...actionable]}
            onSwitch={handleStrategySwitch}
            onClose={() => setSwitchOpen(false)}
          />
        )}
      </div>

      <DiscoverCommandBar
        regime={regime}
        counts={counts}
        refreshing={refreshing}
        onRefresh={handleRefresh}
      />

      <div className="px-4 pt-1">
        <RegimeBanner />
      </div>

      <div className="discover-desk__body">
        <PipelineRail
          actionable={actionable}
          onDeck={onDeck}
          watchlist={watchlist}
          selectedId={selectedId}
          onSelect={setSelectedId}
          scanElement={scanElement}
        />

        <MainStage
          candidate={selectedCandidate}
          onPromote={promoteForSelected}
          onDemote={demoteForSelected}
          onReject={rejectForSelected}
          onMutate={() => void mutate()}
          onSelect={setSelectedId}
        />
      </div>

      {rejectTarget && (
        <RejectReasonModal
          symbol={rejectTarget.symbol}
          onCancel={() => setRejectTarget(null)}
          onConfirm={confirmReject}
        />
      )}
    </div>
  );
}
