"use client";

import { useState, useEffect, useCallback, useRef, useMemo, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Scale, FileSearch, Compass, ClipboardList, Target, Eye, Bot, ScanSearch } from "lucide-react";
import { isMechanical, getTemplateById } from "@/lib/strategy-templates";
import type { AutomationLevel } from "@/types/trading";
import { AnalysisBotDashboard } from "./AnalysisBotDashboard";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import {
  useTriggerAnalysis,
  useCancelAnalysis,
  useAnalysisRuns,
  usePersistedAnalysisRuns,
  draftProposalFromRun,
  type AnalysisRun,
} from "@/lib/hooks/use-analysis";
import { runToAnalysisEntry } from "@/lib/analysis/run-to-entry";
import { fetcher } from "@/lib/api/fetcher";
import type { TradingMode } from "@/types/trading";
import useSWR from "swr";
import { useAnalysisQueue } from "@/lib/hooks/use-analysis-queue";
import { AnalysisCommandBar, type DiscoverPick } from "./AnalysisCommandBar";
import { AnalysisQueue } from "./AnalysisQueue";
import { BriefEmpty } from "./BriefEmpty";
import { BriefLive } from "./BriefLive";
import { BriefVerdict, BriefTradePlan, BriefConditions } from "./BriefVerdict";
import { DRAFT_PLAN_BUYISH } from "@/lib/analysis/draft-plan-gate";
import { normalizeConviction } from "@/lib/services/analysis-result-parse";
import { BriefEvidence } from "./BriefEvidence";
import { BriefArchive } from "./BriefArchive";
import { BriefActions } from "./BriefActions";
import { BriefRelated } from "./BriefRelated";
import {
  PHASES,
  firstFilledPhase,
  hasAnyAnalysis,
  phaseHasData,
  type PhaseKey,
} from "./phases";

function MainTab({
  active,
  onClick,
  icon,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  badge?: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "analysis-main-tab",
        active && "analysis-main-tab--active"
      )}
    >
      {icon}
      <span>{label}</span>
      {badge && (
        <span className={cn(
          "analysis-main-tab__badge",
          active && "analysis-main-tab__badge--active"
        )}>
          {badge}
        </span>
      )}
    </button>
  );
}

export function AnalysisBriefPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: serverModeData } = useSWR<{ mode: string }>("/api/settings/mode", fetcher, {
    onErrorRetry: () => {},
  });
  const serverTradingMode: TradingMode =
    serverModeData?.mode?.toUpperCase() === "LIVE" ? "LIVE" : "PAPER";
  const { data, isLoading, mutate } = usePersistedAnalysisRuns();
  const { trigger: triggerAnalysis, isMutating: isTriggering } = useTriggerAnalysis();
  const { trigger: cancelAnalysis } = useCancelAnalysis();
  const { data: runsData } = useAnalysisRuns();

  const queue = useAnalysisQueue();

  interface CandidateRow {
    symbol: string;
    companyName?: string;
    score?: number;
    sector?: string;
  }
  const { data: candidatesData } = useSWR<{
    automationLevel?: AutomationLevel;
    strategyId?: string;
    candidates: {
      watchlist: CandidateRow[];
      onDeck: CandidateRow[];
      actionable: CandidateRow[];
    };
  }>("/api/discover/candidates", fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
    onErrorRetry: () => {},
  });

  const discoverPicks = useMemo((): DiscoverPick[] => {
    if (!candidatesData?.candidates) return [];
    const { actionable = [], onDeck = [], watchlist = [] } = candidatesData.candidates;
    return [...actionable, ...onDeck, ...watchlist]
      .filter((c) => c.symbol && c.score != null)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 10)
      .map((c) => ({
        symbol: c.symbol,
        companyName: c.companyName,
        score: c.score,
        sector: c.sector,
      }));
  }, [candidatesData]);

  type AnalysisMode = "bot" | "manual";
  const automationLevel = candidatesData?.automationLevel ?? "assisted";
  const mechanicalMode = isMechanical(automationLevel);
  const [mode, setMode] = useState<AnalysisMode>(() =>
    mechanicalMode ? "bot" : "manual",
  );
  const isBotMode = mode === "bot";
  const strategyName = useMemo(() => {
    const id = candidatesData?.strategyId;
    if (!id) return undefined;
    return getTemplateById(id)?.name;
  }, [candidatesData?.strategyId]);

  const analyses = useMemo(() => {
    const rows = (data?.runs ?? []).map(runToAnalysisEntry);
    return [...rows].sort((a, b) => {
      const aHas = hasAnyAnalysis(a);
      const bHas = hasAnyAnalysis(b);
      if (aHas !== bHas) return aHas ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [data]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<PhaseKey | null>(null);
  const [runningSymbol, setRunningSymbol] = useState<string | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const autoTriggered = useRef(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; symbol: string } | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [draftingPlan, setDraftingPlan] = useState(false);
  const [mainTab, setMainTab] = useState<"decision" | "evidence" | "related">("decision");
  const [decisionSubTab, setDecisionSubTab] = useState<"verdict" | "trade-plan" | "conditions">("verdict");

  const discoverHandoff = useMemo(
    () => !!(searchParams.get("setup") || searchParams.get("entry")),
    [searchParams]
  );
  const urlSymbol = searchParams.get("symbol")?.toUpperCase() ?? null;

  useEffect(() => {
    const sym = searchParams.get("symbol");
    if (sym && analyses.length > 0) {
      const match = analyses.find((a) => a.symbol === sym.toUpperCase());
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from URL
      if (match) setSelectedId(match.runId);
    } else if (!selectedId && analyses.length > 0) {
      const firstWithAnalysis = analyses.find(hasAnyAnalysis);
      if (firstWithAnalysis) setSelectedId(firstWithAnalysis.runId);
    }
  }, [analyses, searchParams, selectedId]);

  useEffect(() => {
    const sym = searchParams.get("symbol")?.toUpperCase();
    const shouldAuto =
      searchParams.get("auto") === "1" || searchParams.get("run") === "1";
    if (!sym || !shouldAuto || autoTriggered.current || isTriggering || runningSymbol) return;
    autoTriggered.current = true;
    const entryPrice = searchParams.get("entry")
      ? parseFloat(searchParams.get("entry")!)
      : undefined;
    const stopPrice = searchParams.get("stop")
      ? parseFloat(searchParams.get("stop")!)
      : undefined;
    const targetPrice = searchParams.get("target")
      ? parseFloat(searchParams.get("target")!)
      : undefined;
    const setupType = searchParams.get("setup") ?? undefined;
    void (async () => {
      try {
        setRunningSymbol(sym);
        const res = await triggerAnalysis({
          symbol: sym,
          setupType: setupType || undefined,
          entryPrice: Number.isFinite(entryPrice) ? entryPrice : undefined,
          stopPrice: Number.isFinite(stopPrice) ? stopPrice : undefined,
          targetPrice: Number.isFinite(targetPrice) ? targetPrice : undefined,
        });
        if (res?.runId) {
          setActiveRunId(res.runId);
          setSelectedId(res.runId);
        }
      } catch (err) {
        setRunningSymbol(null);
        toast.error("Analysis failed", {
          description: err instanceof Error ? err.message : "Trigger failed",
        });
      }
    })();
  }, [searchParams, isTriggering, runningSymbol, triggerAnalysis]);

  useEffect(() => {
    const activeRun = runsData?.runs?.find((r: AnalysisRun) => r.status === "RUNNING");
    if (activeRun) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from poll
      setRunningSymbol(activeRun.symbol);
      setActiveRunId(activeRun.runId);
    } else if (runningSymbol && !isTriggering) {
      setRunningSymbol(null);
      mutate();
    }
  }, [runsData, isTriggering, runningSymbol, mutate]);

  const selected = analyses.find((a) => a.runId === selectedId) ?? null;

  const isActionable = selected
    ? DRAFT_PLAN_BUYISH.has(normalizeConviction(selected.convictionRating) ?? "")
    : false;

  useEffect(() => {
    if (!isActionable && decisionSubTab !== "verdict") {
      setDecisionSubTab("verdict");
    }
  }, [isActionable, decisionSubTab]);

  useEffect(() => {
    if (!selected || runningSymbol) return;
    if (activePhase && phaseHasData(selected, activePhase)) return;
    const first = firstFilledPhase(selected);
    if (first) setActivePhase(first);
  }, [selected, runningSymbol, activePhase]);

  const handleTriggerAnalysis = useCallback(
    async (symbol: string) => {
      try {
        setRunningSymbol(symbol);
        queue.markRunning(symbol, "pending");
        const res = await triggerAnalysis({ symbol });
        if (res?.runId) {
          setActiveRunId(res.runId);
          setSelectedId(res.runId);
          queue.markRunning(symbol, res.runId);
        }
      } catch (err: unknown) {
        setRunningSymbol(null);
        setActiveRunId(null);
        queue.markFailed(symbol, err instanceof Error ? err.message : "Failed");
        const message = err instanceof Error ? err.message : "Analysis trigger failed";
        if (message.includes("not found")) {
          toast.error("Invalid ticker", { description: message, duration: 5000 });
        } else if (message.includes("halted")) {
          toast.warning("Stock halted", { description: message, duration: 5000 });
        } else if (message.includes("already in progress")) {
          toast.info("Analysis running", {
            description: `Analysis for ${symbol} is already in progress.`,
          });
        } else {
          toast.error("Analysis failed", { description: message });
        }
      }
    },
    [triggerAnalysis, queue]
  );

  const handleQueueMultiple = useCallback(
    (symbols: string[]) => {
      queue.enqueue(symbols);
      toast.success(`Queued ${symbols.length} symbols`, {
        description: symbols.join(", "),
      });
      if (!runningSymbol && !isTriggering) {
        const first = symbols[0];
        if (first) {
          void handleTriggerAnalysis(first);
        }
      }
    },
    [queue, runningSymbol, isTriggering, handleTriggerAnalysis]
  );

  const handleCancelAnalysis = useCallback(async () => {
    if (!runningSymbol) return;
    try {
      await cancelAnalysis({ symbol: runningSymbol });
      queue.markFailed(runningSymbol, "Cancelled");
      setRunningSymbol(null);
      setActiveRunId(null);
      toast.info("Analysis cancelled", {
        description: `Stopped analysis for ${runningSymbol}.`,
      });
      mutate();
    } catch {
      toast.error("Cancel failed", {
        description: "Could not cancel the analysis. It may have already completed.",
      });
    }
  }, [runningSymbol, cancelAnalysis, mutate, queue]);

  const advancingQueue = useRef(false);

  const handleLiveTerminal = useCallback(
    (result: {
      kind: "complete" | "error";
      runId?: string | null;
      convictionRating?: string | null;
      status?: string;
      error?: string | null;
    }) => {
      const rid = result.runId ?? activeRunId;
      const finishedSymbol = runningSymbol;
      setRunningSymbol(null);
      if (rid) setSelectedId(rid);
      setActiveRunId(rid);
      setActivePhase(null);
      void mutate();

      if (finishedSymbol) {
        if (result.kind === "error") {
          queue.markFailed(finishedSymbol, result.error ?? "Failed");
        } else {
          queue.markCompleted(finishedSymbol, result.convictionRating ?? undefined);
        }
      }

      if (result.kind === "error") {
        toast.error("Analysis failed", {
          description: result.error ?? "Brief ended with an error",
        });
      } else if (result.status === "REVIEW" || !result.convictionRating) {
        toast.message("Analysis needs review", {
          description: "Incomplete evidence — open the brief for details",
        });
      }

      // Auto-advance queue: trigger next pending symbol after a short delay
      if (!advancingQueue.current) {
        advancingQueue.current = true;
        setTimeout(() => {
          advancingQueue.current = false;
          const next = queue.nextPending();
          if (next) {
            toast.info(`Queue advancing`, {
              description: `Starting analysis for ${next}…`,
            });
            void handleTriggerAnalysis(next);
          }
        }, 2000);
      }
    },
    [activeRunId, mutate, queue, runningSymbol, handleTriggerAnalysis]
  );

  const handleCancelQueue = useCallback(() => {
    queue.clearAll();
    toast.info("Queue cleared");
  }, [queue]);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/analysis/runs/${deleteTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Analysis deleted", { description: `${deleteTarget.symbol} removed` });
        if (selectedId === deleteTarget.id) {
          setSelectedId(null);
          setActivePhase(null);
        }
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error("Delete failed", { description: body.error ?? "Unknown error" });
      }
    } catch {
      toast.error("Delete failed", { description: "Network error" });
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
      mutate();
    }
  }, [deleteTarget, selectedId, mutate]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "/" && !e.metaKey && !e.ctrlKey) {
        const input = document.querySelector<HTMLInputElement>("#analysis-ticker-input");
        if (input && document.activeElement !== input) {
          e.preventDefault();
          input.focus();
        }
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const idx = analyses.findIndex((a) => a.runId === selectedId);
        if (e.key === "ArrowDown" && idx < analyses.length - 1) {
          e.preventDefault();
          setSelectedId(analyses[idx + 1].runId);
          setActivePhase(null);
        } else if (e.key === "ArrowUp" && idx > 0) {
          e.preventDefault();
          setSelectedId(analyses[idx - 1].runId);
          setActivePhase(null);
        }
      }
      if (e.key === "Tab" && selected && activePhase !== null) {
        const phaseIdx = PHASES.findIndex((p) => p.key === activePhase);
        if (!e.shiftKey && phaseIdx < PHASES.length - 1) {
          const next = PHASES.slice(phaseIdx + 1).find((p) => phaseHasData(selected, p.key));
          if (next) {
            e.preventDefault();
            setActivePhase(next.key);
          }
        } else if (e.shiftKey && phaseIdx > 0) {
          const prev = [...PHASES.slice(0, phaseIdx)]
            .reverse()
            .find((p) => phaseHasData(selected, p.key));
          if (prev) {
            e.preventDefault();
            setActivePhase(prev.key);
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [analyses, selectedId, selected, activePhase]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="mt-1.5 h-4 w-64" />
        </div>
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  const showEmptyLanding = !runningSymbol && analyses.length === 0 && queue.totalCount === 0;
  const showArchive = analyses.length > 0 && !showEmptyLanding;

  return (
    <div
      className={cn(
        "analysis-stage",
        showEmptyLanding && "analysis-stage--empty",
        runningSymbol && "analysis-stage--live"
      )}
    >
      <div
        className={cn(
          "analysis-atmosphere",
          (selected || runningSymbol) && "analysis-atmosphere--symbol"
        )}
        aria-hidden
      />

      <header
        className={cn(
          "analysis-stage-header",
          showEmptyLanding && "analysis-stage-header--empty"
        )}
      >
        <div className="analysis-stage-header__title-block">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Analysis</h1>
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
          {!isBotMode && !showEmptyLanding && (
            <p className="mt-1 text-sm text-muted-foreground hidden sm:block">
              {queue.isActive
                ? `Queue · ${queue.completedCount + queue.failedCount}/${queue.totalCount} done`
                : runningSymbol
                  ? `Building brief · ${runningSymbol}`
                  : "Decision brief — enter one or multiple tickers"}
            </p>
          )}
          {isBotMode && (
            <p className="mt-1 text-sm text-muted-foreground hidden sm:block">
              Automated analysis of pipeline candidates
            </p>
          )}
        </div>
        {!isBotMode && !showEmptyLanding && (
          <div className="analysis-stage-header__command">
            <AnalysisCommandBar
              proposals={analyses}
              runningSymbol={runningSymbol}
              onTrigger={handleTriggerAnalysis}
              onQueueMultiple={handleQueueMultiple}
              onCancel={handleCancelAnalysis}
              showRecents={false}
              queueCount={queue.pendingCount}
              discoverPicks={discoverPicks}
              pipelineOnly={!isBotMode}
              strategyName={strategyName}
            />
          </div>
        )}
      </header>

      {isBotMode ? (
        <div className="analysis-brief-layout analysis-brief-layout--bot">
          <AnalysisBotDashboard
            pipelineCandidates={discoverPicks}
            strategyName={strategyName}
          />
        </div>
      ) : showEmptyLanding ? (
        <BriefEmpty
          proposals={analyses}
          runningSymbol={runningSymbol}
          onTrigger={handleTriggerAnalysis}
          onQueueMultiple={handleQueueMultiple}
          onCancel={handleCancelAnalysis}
          discoverPicks={discoverPicks}
          pipelineOnly={!isBotMode}
          strategyName={strategyName}
        />
      ) : (
        <div
          className={cn(
            "analysis-brief-layout",
            showArchive && "analysis-brief-layout--with-archive"
          )}
        >
          {showArchive && (
            <div className="analysis-archive-col">
              <BriefArchive
                entries={analyses}
                selectedId={selectedId}
                runningSymbol={runningSymbol}
                onSelect={(runId) => {
                  setSelectedId(runId);
                  setActivePhase(null);
                }}
                onDelete={(runId, symbol) => setDeleteTarget({ id: runId, symbol })}
              />
              {queue.totalCount > 0 && (
                <AnalysisQueue
                  items={queue.items}
                  pendingCount={queue.pendingCount}
                  completedCount={queue.completedCount}
                  failedCount={queue.failedCount}
                  totalCount={queue.totalCount}
                  onRemove={queue.remove}
                  onClearCompleted={queue.clearCompleted}
                  onCancelAll={handleCancelQueue}
                />
              )}
            </div>
          )}

          <div className="analysis-main-stage">
            {runningSymbol ? (
              <BriefLive
                symbol={runningSymbol}
                runId={activeRunId}
                onCancel={handleCancelAnalysis}
                onTerminal={handleLiveTerminal}
              />
            ) : selected ? (
              <div className="analysis-brief-tabbed">
                {/* Top-level tabs: Decision | Evidence */}
                <div className="analysis-main-tabs">
                  <MainTab
                    active={mainTab === "decision"}
                    onClick={() => setMainTab("decision")}
                    icon={<Scale className="h-4 w-4" />}
                    label="Decision"
                  />
                  <MainTab
                    active={mainTab === "evidence"}
                    onClick={() => setMainTab("evidence")}
                    icon={<FileSearch className="h-4 w-4" />}
                    label="Evidence"
                    badge={hasAnyAnalysis(selected) ? String(
                      PHASES.filter(p => phaseHasData(selected, p.key)).length
                    ) : undefined}
                  />
                  <MainTab
                    active={mainTab === "related"}
                    onClick={() => setMainTab("related")}
                    icon={<Compass className="h-4 w-4" />}
                    label="Related"
                  />
                </div>

                {/* Tab content */}
                <div className="analysis-tab-panel">
                  {mainTab === "decision" ? (
                    <div className="analysis-tab-panel__decision">
                      {/* Decision sub-tabs */}
                      <div className="analysis-sub-tabs">
                        <button
                          type="button"
                          className={cn("analysis-sub-tab", decisionSubTab === "verdict" && "analysis-sub-tab--active")}
                          onClick={() => setDecisionSubTab("verdict")}
                        >
                          <Scale className="h-3.5 w-3.5" /> Verdict
                        </button>
                        {isActionable && (
                          <button
                            type="button"
                            className={cn("analysis-sub-tab", decisionSubTab === "trade-plan" && "analysis-sub-tab--active")}
                            onClick={() => setDecisionSubTab("trade-plan")}
                          >
                            <Target className="h-3.5 w-3.5" /> Trade Plan
                          </button>
                        )}
                        {isActionable && (
                          <button
                            type="button"
                            className={cn("analysis-sub-tab", decisionSubTab === "conditions" && "analysis-sub-tab--active")}
                            onClick={() => setDecisionSubTab("conditions")}
                          >
                            <Eye className="h-3.5 w-3.5" /> Conditions
                          </button>
                        )}
                      </div>

                      {/* Decision sub-tab content */}
                      <div className="analysis-sub-panel">
                        {decisionSubTab === "verdict" ? (
                          <BriefVerdict
                            entry={selected}
                            fromDiscover={discoverHandoff && selected.symbol === urlSymbol}
                          >
                            <BriefActions
                              entry={selected}
                              serverTradingMode={serverTradingMode}
                              rerunDisabled={!!runningSymbol}
                              drafting={draftingPlan}
                              onRerun={() => handleTriggerAnalysis(selected.symbol)}
                              onDelete={() =>
                                setDeleteTarget({ id: selected.runId, symbol: selected.symbol })
                              }
                              onDraft={async () => {
                                try {
                                  setDraftingPlan(true);
                                  const res = await draftProposalFromRun(selected.runId);
                                  toast.success(
                                    res.alreadyExists ? "Already drafted" : "Draft proposal created",
                                    {
                                      description:
                                        res.message ??
                                        "Creates a proposal for your approval. Does not send an order.",
                                      action: {
                                        label: "Open",
                                        onClick: () =>
                                          router.push(
                                            `/proposals?id=${encodeURIComponent(res.proposalId)}`
                                          ),
                                      },
                                    }
                                  );
                                  mutate();
                                  router.push(`/proposals?id=${encodeURIComponent(res.proposalId)}`);
                                } catch (err) {
                                  toast.error("Draft Plan blocked", {
                                    description:
                                      err instanceof Error ? err.message : "Could not create proposal",
                                  });
                                } finally {
                                  setDraftingPlan(false);
                                }
                              }}
                            />
                          </BriefVerdict>
                        ) : decisionSubTab === "trade-plan" ? (
                          <BriefTradePlan entry={selected} />
                        ) : (
                          <BriefConditions entry={selected} />
                        )}
                      </div>
                    </div>
                  ) : mainTab === "evidence" ? (
                    <div className="analysis-tab-panel__evidence">
                      {hasAnyAnalysis(selected) ? (
                        <BriefEvidence
                          entry={selected}
                          activePhase={activePhase}
                          onSelectPhase={setActivePhase}
                        />
                      ) : (
                        <div className="analysis-evidence-empty">
                          <p className="text-[0.9375rem] text-muted-foreground">
                            No evidence payload yet — re-run if this failed or timed out.
                          </p>
                          <button
                            type="button"
                            onClick={() => handleTriggerAnalysis(selected.symbol)}
                            disabled={!!runningSymbol}
                            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted/40 tap-scale disabled:opacity-50"
                          >
                            Re-run {selected.symbol}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="analysis-tab-panel__related">
                      <BriefRelated
                        currentSymbol={selected.symbol}
                        currentSector={selected.instrumentIdentity?.sector}
                        candidates={discoverPicks}
                        onAnalyze={handleTriggerAnalysis}
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="analysis-main-stage__idle">
                <p className="text-sm text-muted-foreground">
                  Select a run from the left, or enter a ticker above.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <Dialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Analysis</DialogTitle>
            <DialogDescription>
              Delete the analysis run for <strong>{deleteTarget?.symbol}</strong>? This removes
              the saved brief from history. Linked proposals are not deleted. This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="flex-1 rounded-xl bg-loss/90 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-loss active:scale-[0.98] disabled:opacity-50"
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
              className="flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-all hover:bg-muted/80 active:scale-[0.98]"
            >
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
