"use client";

import { useEffect, useMemo, useState } from "react";
import { mutate as globalMutate } from "swr";
import { Radar, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";
import { useMarketRegime } from "@/lib/hooks/use-market-regime";
import { useScanStream } from "@/lib/hooks/use-scan-stream";
import {
  useDiscoverPipeline,
  usePromoteCandidate,
  useDemoteCandidate,
  useRejectCandidate,
  type DiscoverCandidate,
} from "@/lib/hooks/use-discover-pipeline";
import { MarketContextBar } from "@/components/discovery/MarketContextBar";
import { LiveScanProgress } from "@/components/discovery/LiveScanProgress";
import { PipelineColumn } from "@/components/discovery/PipelineColumn";
import { DiscoverBriefingCard } from "@/components/discovery/DiscoverBriefingCard";
import { SuggestionsBanner } from "@/components/discovery/SuggestionsBanner";
import { RejectReasonModal } from "@/components/discovery/RejectReasonModal";
import { CandidateDetailPanel } from "@/components/discovery/CandidateDetailPanel";
import { FunnelStrip } from "@/components/discovery/FunnelStrip";

export default function DiscoverPage() {
  const { regime, isLoading: regimeLoading } = useMarketRegime();
  const { watchlist, onDeck, actionable, counts, isLoading, error, mutate } =
    useDiscoverPipeline();
  const { trigger: triggerPromote } = usePromoteCandidate();
  const { trigger: triggerDemote } = useDemoteCandidate();
  const { trigger: triggerReject } = useRejectCandidate();

  // Store id only — derive live row from pipeline lists (avoids flash on SWR refresh)
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [rejectTarget, setRejectTarget] = useState<DiscoverCandidate | null>(null);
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
      watchlist.find((c) => c.id === selectedId) ??
      onDeck.find((c) => c.id === selectedId) ??
      actionable.find((c) => c.id === selectedId) ??
      null
    );
  }, [selectedId, watchlist, onDeck, actionable]);

  // Refresh board when scan lands new names (debounced by count change only)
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
    } catch {
      /* ignore */
    }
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
      // Stale banner / double-click on Actionable — don't crash the page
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
      watchlist.find((x) => x.id === id) ??
      onDeck.find((x) => x.id === id) ??
      actionable.find((x) => x.id === id) ??
      null;
    if (c) setRejectTarget(c);
  }

  async function confirmReject(reason: string) {
    if (!rejectTarget) return;
    await triggerReject({ id: rejectTarget.id, reason });
    if (selectedId === rejectTarget.id) setSelectedId(null);
    setRejectTarget(null);
    void mutate();
  }

  // First load only — never replace the whole board with shimmer on revalidate
  if ((isLoading || regimeLoading) && totalActive === 0 && !regime) {
    return (
      <div className="space-y-4 p-4 md:p-6">
        <div className="h-10 rounded-xl border border-border/40 bg-card/30" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="h-[360px] rounded-xl border border-border/40 bg-card/20" />
          <div className="h-[360px] rounded-xl border border-border/40 bg-card/20" />
          <div className="h-[360px] rounded-xl border border-border/40 bg-card/20" />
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

  return (
    <div className="space-y-3 p-4 md:p-6">
      <MarketContextBar regime={regime} />

      <DiscoverBriefingCard
        onPromote={handlePromote}
        onSelect={(id) => setSelectedId(id)}
      />

      <FunnelStrip />

      <SuggestionsBanner onPromote={handlePromote} />

      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span>
            Pipeline:{" "}
            <span className="font-bold text-foreground">{counts.WATCHLIST}</span>{" "}
            qualified
          </span>
          <span className="text-accent">→</span>
          <span>
            <span className="font-bold text-foreground">{counts.ON_DECK}</span> on
            deck
          </span>
          <span className="text-accent">→</span>
          <span>
            <span className="font-bold text-profit">{counts.ACTIONABLE}</span>{" "}
            actionable
          </span>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          title="Re-run the SEPA universe scan and update the pipeline"
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground transition-all",
            refreshing
              ? "cursor-not-allowed opacity-60"
              : "hover:border-accent/40 hover:bg-accent/5 hover:text-foreground active:scale-[0.98]"
          )}
        >
          {refreshing ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Radar className="h-3 w-3" />
          )}
          {refreshing ? "Scanning…" : "Refresh"}
        </button>
      </div>

      {(preparing || scanId || startError) && (
        <LiveScanProgress
          scan={
            startError
              ? {
                  ...scan,
                  error: startError,
                  isComplete: true,
                  phaseMessage: startError,
                }
              : scan
          }
          regime={regime}
          preparing={preparing && !scanId}
          onCancel={refreshing ? handleCancelScan : undefined}
        />
      )}
      {!refreshing && !scanId && lastSummary && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-profit/20 bg-profit/[0.04] px-3 py-2 text-xs">
          <span className="text-foreground/90">{lastSummary}</span>
          <button
            type="button"
            onClick={() => setLastSummary(null)}
            className="text-muted-foreground hover:text-foreground"
          >
            Dismiss
          </button>
        </div>
      )}

      <div
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
        style={{ minHeight: "calc(100vh - 280px)" }}
      >
        <div className="flex min-h-[320px] flex-col overflow-hidden rounded-xl border border-border/50 bg-card/40">
          <PipelineColumn
            title="Qualified"
            count={counts.WATCHLIST}
            stage="WATCHLIST"
            candidates={watchlist}
            selectedId={selectedId}
            onSelect={(c) => setSelectedId(c.id)}
            onPromote={handlePromote}
            onDemote={handleDemote}
            onReject={requestReject}
            emptyMessage={
              refreshing
                ? "Scan running — qualified names will land here when enrichment finishes."
                : "No SEPA-qualified candidates yet. Run a scan to fill this column."
            }
            emptyActionLabel={
              totalActive === 0 && !refreshing ? "Run first scan" : undefined
            }
            onEmptyAction={
              totalActive === 0 && !refreshing ? handleRefresh : undefined
            }
          />
        </div>
        <div className="flex min-h-[320px] flex-col overflow-hidden rounded-xl border border-accent/20 bg-card/40">
          <PipelineColumn
            title="On Deck"
            count={counts.ON_DECK}
            stage="ON_DECK"
            candidates={onDeck}
            selectedId={selectedId}
            onSelect={(c) => setSelectedId(c.id)}
            onPromote={handlePromote}
            onDemote={handleDemote}
            onReject={requestReject}
            emptyMessage="Promote from Qualified when a setup starts forming."
            accentClass="border-accent/20"
          />
        </div>
        <div className="flex min-h-[320px] flex-col overflow-hidden rounded-xl border border-profit/20 bg-card/40">
          <PipelineColumn
            title="Actionable"
            count={counts.ACTIONABLE}
            stage="ACTIONABLE"
            candidates={actionable}
            selectedId={selectedId}
            onSelect={(c) => setSelectedId(c.id)}
            onPromote={handlePromote}
            onDemote={handleDemote}
            onReject={requestReject}
            onTrade={(id) => setSelectedId(id)}
            emptyMessage="Move stocks here near entry with a complete trade plan."
            accentClass="border-profit/20"
          />
        </div>
      </div>

      {selectedCandidate && (
        <CandidateDetailPanel
          candidate={selectedCandidate}
          onClose={() => setSelectedId(null)}
          onPromote={
            selectedCandidate.stage === "WATCHLIST" ||
            selectedCandidate.stage === "ON_DECK"
              ? () => handlePromote(selectedCandidate.id)
              : undefined
          }
          onDemote={
            selectedCandidate.stage === "ON_DECK" ||
            selectedCandidate.stage === "ACTIONABLE"
              ? () => handleDemote(selectedCandidate.id)
              : undefined
          }
          onReject={() => requestReject(selectedCandidate.id)}
          onMutate={() => void mutate()}
        />
      )}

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
