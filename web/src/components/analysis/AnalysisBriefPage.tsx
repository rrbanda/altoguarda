"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";
import { ModeBadge } from "@/components/shell/ModeBadge";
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
import { AnalysisCommandBar } from "./AnalysisCommandBar";
import { BriefEmpty } from "./BriefEmpty";
import { BriefLive } from "./BriefLive";
import { BriefVerdict } from "./BriefVerdict";
import { BriefEvidence } from "./BriefEvidence";
import { BriefArchive } from "./BriefArchive";
import { BriefActions } from "./BriefActions";
import {
  PHASES,
  firstFilledPhase,
  hasAnyAnalysis,
  phaseHasData,
  type PhaseKey,
} from "./phases";

export function AnalysisBriefPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: serverModeData } = useSWR<{ mode: string }>("/api/settings/mode", fetcher);
  const serverTradingMode: TradingMode =
    serverModeData?.mode?.toUpperCase() === "LIVE" ? "LIVE" : "PAPER";
  const { data, isLoading, mutate } = usePersistedAnalysisRuns();
  const { trigger: triggerAnalysis, isMutating: isTriggering } = useTriggerAnalysis();
  const { trigger: cancelAnalysis } = useCancelAnalysis();
  const { data: runsData } = useAnalysisRuns();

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
        const res = await triggerAnalysis({ symbol });
        if (res?.runId) {
          setActiveRunId(res.runId);
          setSelectedId(res.runId);
        }
      } catch (err: unknown) {
        setRunningSymbol(null);
        setActiveRunId(null);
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
    [triggerAnalysis]
  );

  const handleCancelAnalysis = useCallback(async () => {
    if (!runningSymbol) return;
    try {
      await cancelAnalysis({ symbol: runningSymbol });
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
  }, [runningSymbol, cancelAnalysis, mutate]);

  const handleLiveTerminal = useCallback(
    (result: {
      kind: "complete" | "error";
      runId?: string | null;
      convictionRating?: string | null;
      status?: string;
      error?: string | null;
    }) => {
      const rid = result.runId ?? activeRunId;
      setRunningSymbol(null);
      if (rid) setSelectedId(rid);
      setActiveRunId(rid);
      setActivePhase(null);
      void mutate();
      if (result.kind === "error") {
        toast.error("Analysis failed", {
          description: result.error ?? "Brief ended with an error",
        });
      } else if (result.status === "REVIEW" || !result.convictionRating) {
        toast.message("Analysis needs review", {
          description: "Incomplete evidence — open the brief for details",
        });
      }
    },
    [activeRunId, mutate]
  );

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

  const showEmptyLanding = !runningSymbol && analyses.length === 0;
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
            <ModeBadge />
          </div>
          {!showEmptyLanding && (
            <p className="mt-1 text-sm text-muted-foreground hidden sm:block">
              {runningSymbol
                ? `Building brief · ${runningSymbol}`
                : "Decision brief for one name"}
            </p>
          )}
        </div>
        {!showEmptyLanding && (
          <div className="analysis-stage-header__command">
            <AnalysisCommandBar
              proposals={analyses}
              runningSymbol={runningSymbol}
              onTrigger={handleTriggerAnalysis}
              onCancel={handleCancelAnalysis}
              showRecents={false}
            />
          </div>
        )}
      </header>

      {showEmptyLanding ? (
        <BriefEmpty
          proposals={analyses}
          runningSymbol={runningSymbol}
          onTrigger={handleTriggerAnalysis}
          onCancel={handleCancelAnalysis}
        />
      ) : (
        <div
          className={cn(
            "analysis-brief-layout",
            showArchive && "analysis-brief-layout--with-archive"
          )}
        >
          {showArchive && (
            <BriefArchive
              entries={analyses}
              selectedId={selectedId}
              runningSymbol={runningSymbol}
              onSelect={(runId) => {
                setSelectedId(runId);
                setActivePhase(null);
              }}
            />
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
              <div className="analysis-brief-split">
                <div className="analysis-brief-split__decision">
                  <BriefVerdict
                    entry={selected}
                    fromDiscover={discoverHandoff && selected.symbol === urlSymbol}
                  />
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
                </div>
                <div className="analysis-brief-split__evidence">
                  {hasAnyAnalysis(selected) ? (
                    <BriefEvidence
                      entry={selected}
                      activePhase={activePhase}
                      onSelectPhase={setActivePhase}
                    />
                  ) : (
                    <div className="analysis-evidence-empty">
                      <p className="text-sm text-muted-foreground">
                        No evidence payload yet — re-run if this failed or timed out.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleTriggerAnalysis(selected.symbol)}
                        disabled={!!runningSymbol}
                        className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-muted/40 tap-scale disabled:opacity-50"
                      >
                        Re-run {selected.symbol}
                      </button>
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
