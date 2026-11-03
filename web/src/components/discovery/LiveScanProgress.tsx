"use client";

import { Loader2, Radar, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/Progress";
import type { ScanStreamState, ScanCandidate } from "@/lib/hooks/use-scan-stream";
import type { RegimeData } from "@/lib/hooks/use-market-regime";

interface LiveScanProgressProps {
  scan: ScanStreamState;
  regime: RegimeData | null;
  preparing?: boolean;
  onCancel?: () => void;
}

const PHASE_LABELS: Record<string, string> = {
  market_closed: "Market closed",
  universe: "Building universe",
  prefilter: "Fetching bars",
  sepa: "SEPA filter",
  enrich: "AI enrichment",
  enrichment: "AI enrichment",
  pipeline: "Writing pipeline",
  complete: "Complete",
};

function chipClass(c: ScanCandidate, currentSymbol: string | null): string {
  if (c.symbol === currentSymbol || c.status === "analyzing") {
    return "bg-accent/15 text-accent ring-1 ring-accent/40";
  }
  if (c.status === "scored") {
    const score = c.result?.score ?? 0;
    const filtered =
      c.result?.setupType === "FILTERED" ||
      c.result?.setupType === "SKIP" ||
      score < 40;
    return filtered
      ? "bg-muted/50 text-muted-foreground/70 line-through decoration-muted-foreground/30"
      : "bg-profit/10 text-profit";
  }
  if (c.status === "done") {
    return "bg-muted/40 text-muted-foreground/60";
  }
  return "bg-muted/30 text-muted-foreground/50";
}

function sourceBreakdown(candidates: ScanCandidate[]) {
  const counts: Record<string, number> = {};
  for (const c of candidates) {
    const key = (c.source || "other").toLowerCase();
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([source, n]) => `${n} ${source}`)
    .join(" · ");
}

export function LiveScanProgress({
  scan,
  regime,
  preparing = false,
  onCancel,
}: LiveScanProgressProps) {
  const isEnrichment =
    scan.phase === "enrichment" || scan.phase === "enrich";
  const scored = scan.candidates.filter((c) => c.status === "scored").length;
  const filtered = scan.candidates.filter(
    (c) =>
      c.status === "scored" &&
      (c.result?.setupType === "FILTERED" || c.result?.setupType === "SKIP")
  ).length;
  const passedToPipeline = scan.candidates.filter(
    (c) =>
      c.status === "scored" &&
      c.result?.setupType !== "FILTERED" &&
      c.result?.setupType !== "SKIP" &&
      (c.result?.score ?? 0) >= 40
  ).length;

  // During enrichment, progress is "completed of enrich-total";
  // treat current symbol as in-progress so bar isn't stuck at 0%.
  const enrichDone = isEnrichment ? scan.progress : 0;
  const enrichTotal = isEnrichment ? scan.total : 0;
  const enrichCurrent = isEnrichment && scan.currentSymbol ? 1 : 0;
  const displayDone = isEnrichment
    ? Math.min(enrichDone + enrichCurrent, enrichTotal || enrichDone)
    : scan.progress;
  const displayTotal = scan.total;
  const pct =
    displayTotal > 0
      ? Math.min(100, Math.round((displayDone / displayTotal) * 100))
      : 0;

  const phaseLabel = scan.phase
    ? PHASE_LABELS[scan.phase] ?? scan.phase
    : preparing
      ? "Starting"
      : "Connecting";

  const headline =
    scan.error ??
    scan.phaseMessage ??
    (preparing
      ? "Starting scan — assessing market regime and opening stream…"
      : scan.isConnected
        ? "Waiting for universe…"
        : "Connecting to scan stream…");

  const mmSs = `${Math.floor(scan.elapsedSeconds / 60)}:${String(
    scan.elapsedSeconds % 60
  ).padStart(2, "0")}`;

  return (
    <div className="rounded-xl border border-accent/20 bg-gradient-to-r from-accent/[0.04] via-transparent to-profit/[0.03] p-4 space-y-4 animate-fade-up">
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-accent/10 p-2 shrink-0">
          {scan.isComplete && !scan.error ? (
            <Radar className="h-5 w-5 text-profit" />
          ) : (
            <Radar
              className="h-5 w-5 text-accent animate-spin"
              style={{ animationDuration: "3s" }}
            />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-accent">
              {phaseLabel}
            </span>
            {scan.currentSymbol && (
              <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold text-accent tabular-nums">
                {scan.currentSymbol}
              </span>
            )}
            {scan.lastToolLabel && (
              <span className="text-[10px] text-muted-foreground truncate">
                {scan.lastToolLabel}
              </span>
            )}
          </div>
          <p className="text-sm font-medium leading-snug">{headline}</p>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {displayTotal > 0 ? (
              isEnrichment ? (
                <>
                  Enriching {displayDone} / {displayTotal} · {pct}% · {mmSs}
                </>
              ) : (
                <>
                  {displayDone} / {displayTotal} · {pct}% · {mmSs}
                </>
              )
            ) : (
              <>Elapsed {mmSs}</>
            )}
            {scan.candidates.length > 0 && (
              <>
                {" "}
                · Universe {scan.candidates.length}
                {filtered > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {filtered} filtered
                  </span>
                )}
                {passedToPipeline > 0 && (
                  <span className="text-profit">
                    {" "}
                    · {passedToPipeline} to pipeline
                  </span>
                )}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {displayTotal > 0 && (
            <span className="text-lg font-bold tabular-nums text-accent">
              {pct}%
            </span>
          )}
          {onCancel && !scan.isComplete && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            >
              <Square className="h-2.5 w-2.5" />
              Stop
            </button>
          )}
        </div>
      </div>

      {displayTotal > 0 && (
        <Progress value={pct} className="h-1.5" />
      )}

      {/* Inputs */}
      <div className="grid gap-2 sm:grid-cols-3 text-[11px]">
        <div className="rounded-lg border border-border/60 bg-background/50 px-3 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            Regime
          </p>
          <p className="mt-0.5 font-medium">
            {regime?.regime?.replace("_", " ") ?? "—"}
            {regime != null && (
              <span className="text-muted-foreground font-normal">
                {" "}
                · VIX {regime.vix.toFixed(1)}
              </span>
            )}
          </p>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/50 px-3 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            Universe input
          </p>
          <p className="mt-0.5 font-medium">
            {scan.candidates.length > 0
              ? `${scan.candidates.length} symbols`
              : preparing || !scan.isConnected
                ? "Resolving movers + actives…"
                : "Waiting…"}
          </p>
          {scan.candidates.length > 0 && (
            <p className="mt-0.5 text-muted-foreground truncate">
              {sourceBreakdown(scan.candidates)}
            </p>
          )}
        </div>
        <div className="rounded-lg border border-border/60 bg-background/50 px-3 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            Pipeline steps
          </p>
          <p className="mt-0.5 text-muted-foreground leading-relaxed">
            Universe → bars → SEPA 8/8 → enrich → pipeline
          </p>
        </div>
      </div>

      {/* Live symbol chips */}
      {scan.candidates.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Live universe</span>
            <span className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" /> analyzing
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-profit" /> passed
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" /> pending / filtered
              </span>
            </span>
          </div>
          <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
            {scan.candidates.map((c) => (
              <span
                key={c.symbol}
                title={[
                  c.symbol,
                  c.source,
                  c.status,
                  c.result?.score != null ? `score ${c.result.score}` : null,
                  c.result?.trendStatus,
                  c.lastToolLabel,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                className={cn(
                  "rounded-md px-1.5 py-0.5 text-[9px] font-bold tabular-nums transition-all duration-300",
                  chipClass(c, scan.currentSymbol)
                )}
              >
                {c.symbol}
                {c.status === "analyzing" && (
                  <Loader2 className="ml-0.5 inline h-2 w-2 animate-spin" />
                )}
                {c.status === "scored" &&
                  c.result?.score != null &&
                  c.result.score > 0 && (
                    <span className="ml-0.5 font-semibold opacity-70">
                      {c.result.score}
                    </span>
                  )}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Building candidate list from market movers, most-active, and existing pipeline…
        </div>
      )}

      {scan.agentText && (
        <p className="rounded-lg border border-border/50 bg-background/40 px-3 py-2 text-[11px] text-muted-foreground line-clamp-3">
          {scan.agentText}
        </p>
      )}
    </div>
  );
}
