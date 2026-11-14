"use client";

import { useEffect, useMemo, useState } from "react";
import { mutate as globalMutate } from "swr";
import { Bot, Radar, ScanSearch } from "lucide-react";
import { cn } from "@/lib/utils";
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
import { ScreenerBar } from "./ScreenerBar";
import { CandidateList } from "./CandidateList";
import { CandidateDetail } from "./CandidateDetail";
import { BotDashboard } from "./BotDashboard";
import { StrategySwitchPanel } from "./StrategySwitchPanel";
import { isMechanical } from "@/lib/strategy-templates";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

type DiscoverMode = "bot" | "manual";

export function DiscoverDesk() {
  const { regime, isLoading: regimeLoading } = useMarketRegime();
  const { data: regimeStrategy } = useRegimeStrategy();
  const { automationLevel, watchlist, onDeck, actionable, results, counts, isLoading, error, mutate } =
    useDiscoverPipeline();
  const mechanicalMode = isMechanical(automationLevel);
  const { trigger: triggerPromote } = usePromoteCandidate();
  const { trigger: triggerDemote } = useDemoteCandidate();
  const { trigger: triggerReject } = useRejectCandidate();

  const [mode, setMode] = useState<DiscoverMode>(() =>
    mechanicalMode ? "bot" : "manual",
  );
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
  const totalActive = mechanicalMode
    ? results.length
    : counts.WATCHLIST + counts.ON_DECK + counts.ACTIONABLE;

  const selectedCandidate = useMemo(() => {
    if (selectedId == null) return null;
    const all = [...actionable, ...onDeck, ...watchlist, ...results];
    return all.find((c) => c.id === selectedId) ?? null;
  }, [selectedId, watchlist, onDeck, actionable, results]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
    const all = [...actionable, ...onDeck, ...watchlist, ...results];
    const c = all.find((x) => x.id === id);
    if (c) setRejectTarget({ id: c.id, symbol: c.symbol });
  }

  async function confirmReject(reason: string) {
    if (!rejectTarget) return;
    await triggerReject({ id: rejectTarget.id, reason });
    if (selectedId === rejectTarget.id) setSelectedId(null);
    setRejectTarget(null);
    void mutate();
  }

  if ((isLoading || regimeLoading) && totalActive === 0 && !regime) {
    return (
      <div className="discover-desk">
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
        title="Failed to load screener"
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

  const isBotMode = mode === "bot";

  return (
    <div className="discover-desk">
      <div className="discover-atmosphere" />

      <div className="px-4 pt-3 space-y-2">
        <ScreenerBar
          counts={counts}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          switchOpen={switchOpen}
          onToggleSwitch={() => setSwitchOpen(!switchOpen)}
          hideActions={isBotMode}
        />

        {switchOpen && (
          <StrategySwitchPanel
            candidates={[...watchlist, ...onDeck, ...actionable]}
            onSwitch={handleStrategySwitch}
            onClose={() => setSwitchOpen(false)}
          />
        )}

        {/* Mode tabs */}
        <div className="discover-mode-tabs">
          <button
            type="button"
            onClick={() => setMode("bot")}
            className={cn("discover-mode-tab", isBotMode && "discover-mode-tab--active")}
          >
            <Bot className="h-3.5 w-3.5" />
            Bot
          </button>
          <button
            type="button"
            onClick={() => setMode("manual")}
            className={cn("discover-mode-tab", !isBotMode && "discover-mode-tab--active")}
          >
            <ScanSearch className="h-3.5 w-3.5" />
            Manual
          </button>
        </div>
      </div>

      <div className="discover-desk__body">
        {isBotMode ? (
          <BotDashboard
            scanElement={scanElement}
            candidates={[...actionable, ...onDeck, ...watchlist, ...results]}
          />
        ) : (
          <>
            <CandidateList
              watchlist={watchlist}
              onDeck={onDeck}
              actionable={actionable}
              results={results}
              selectedId={selectedId}
              onSelect={setSelectedId}
              scanElement={scanElement}
              isMechanical={mechanicalMode}
              lastScreened={regimeStrategy?.byosLastScreened ?? null}
            />

            <CandidateDetail
              candidate={selectedCandidate}
              onPromote={promoteForSelected}
              onDemote={demoteForSelected}
              onReject={rejectForSelected}
              onMutate={() => void mutate()}
              onSelect={setSelectedId}
              automationLevel={automationLevel}
            />
          </>
        )}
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
