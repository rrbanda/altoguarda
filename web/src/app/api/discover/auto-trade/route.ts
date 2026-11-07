/**
 * POST /api/discover/auto-trade — fully agentic paper-mode pipeline
 *
 * Chains: pick top Actionable/On Deck candidates → trigger analysis →
 * poll for completion → draft proposal (if BUY/STRONG_BUY) → auto-approve.
 *
 * PAPER MODE ONLY. Will not run in LIVE mode (AGENTS.md rule #3).
 * Gated by PAPER_AUTO_APPROVE=true.
 *
 * Designed to be called from a Hermes cron job after the pre-market scan.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getCandidatesByStage } from "@/lib/services/candidate-service";
import {
  getAnalysisRun,
  listAnalysisRuns,
  draftProposalFromAnalysisRun,
} from "@/lib/services/analysis-run-service";
import { approveProposal } from "@/lib/services/proposal-service";

const MAX_CANDIDATES = 3;
const ANALYSIS_POLL_INTERVAL_MS = 10_000;
const ANALYSIS_TIMEOUT_MS = 5 * 60_000;

function isPaperAutoApprove(): boolean {
  const mode = (process.env.TRADING_MODE ?? "PAPER").toUpperCase();
  if (mode === "LIVE") return false;
  return mode === "PAPER" && process.env.PAPER_AUTO_APPROVE === "true";
}

function internalApiUrl(): string {
  return (
    process.env.INTERNAL_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://127.0.0.1:3000"
  );
}

interface StepResult {
  symbol: string;
  step: string;
  success: boolean;
  detail: string;
  proposalId?: string;
  conviction?: string;
  runId?: string;
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  if (!isPaperAutoApprove()) {
    const mode = (process.env.TRADING_MODE ?? "PAPER").toUpperCase();
    return NextResponse.json(
      {
        error: "Auto-trade not enabled",
        detail:
          mode === "LIVE"
            ? "Auto-trade is permanently disabled in LIVE mode"
            : "Set PAPER_AUTO_APPROVE=true and TRADING_MODE=PAPER to enable",
      },
      { status: 403 }
    );
  }

  const forwardHeaders: Record<string, string> = {};
  const cookie = req.headers.get("cookie");
  const apiKey =
    req.headers.get("x-api-key") ||
    (req.headers.get("authorization")?.startsWith("Bearer ")
      ? req.headers.get("authorization")!.slice(7)
      : null);
  if (cookie) forwardHeaders.cookie = cookie;
  if (apiKey) forwardHeaders["x-api-key"] = apiKey;

  // 1. Pick top candidates from Actionable, then On Deck
  const actionable = await getCandidatesByStage("ACTIONABLE");
  const onDeck = await getCandidatesByStage("ON_DECK");
  const candidates = [...actionable, ...onDeck].slice(0, MAX_CANDIDATES);

  if (candidates.length === 0) {
    return NextResponse.json({
      status: "NO_CANDIDATES",
      message: "No Actionable or On Deck candidates to process",
      results: [],
    });
  }

  // Filter out candidates that already have a recent analysis (within 24h)
  const recentCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const toAnalyze: typeof candidates = [];
  for (const c of candidates) {
    const existing = await listAnalysisRuns({ symbol: c.symbol, limit: 1 });
    const recent = existing[0];
    if (
      recent &&
      new Date(recent.startedAt) > recentCutoff &&
      (recent.status === "COMPLETED" || recent.status === "RUNNING")
    ) {
      continue;
    }
    toAnalyze.push(c);
  }

  if (toAnalyze.length === 0) {
    return NextResponse.json({
      status: "ALL_ANALYZED",
      message: "All top candidates already analyzed within 24h",
      results: [],
    });
  }

  // Fire-and-forget the pipeline
  const baseUrl = internalApiUrl();
  runAutoTradePipeline(baseUrl, toAnalyze, forwardHeaders).catch((err) => {
    console.error("[auto-trade] Pipeline failed:", err);
  });

  return NextResponse.json(
    {
      status: "RUNNING",
      message: `Auto-trade pipeline started for ${toAnalyze.length} candidate(s)`,
      symbols: toAnalyze.map((c) => c.symbol),
    },
    { status: 202 }
  );
}

async function runAutoTradePipeline(
  baseUrl: string,
  candidates: Array<{ symbol: string; setupType?: string | null }>,
  headers: Record<string, string>
) {
  const results: StepResult[] = [];

  for (const candidate of candidates) {
    const symbol = candidate.symbol;
    console.log(`[auto-trade] Processing ${symbol}`);

    // Step 1: Trigger analysis
    let runId: string;
    try {
      const triggerResp = await fetch(`${baseUrl}/api/analysis/trigger`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          setupType: candidate.setupType ?? "SEPA",
        }),
      });

      const triggerBody = await triggerResp.json();

      if (!triggerResp.ok) {
        if (triggerResp.status === 409) {
          runId = triggerBody.runId;
          console.log(`[auto-trade] ${symbol}: analysis already running (${runId})`);
        } else {
          results.push({
            symbol,
            step: "trigger",
            success: false,
            detail: triggerBody.error ?? `HTTP ${triggerResp.status}`,
          });
          continue;
        }
      } else {
        runId = triggerBody.runId;
      }

      console.log(`[auto-trade] ${symbol}: analysis triggered (${runId})`);
    } catch (err) {
      results.push({
        symbol,
        step: "trigger",
        success: false,
        detail: err instanceof Error ? err.message : "Trigger failed",
      });
      continue;
    }

    // Step 2: Poll for completion
    const deadline = Date.now() + ANALYSIS_TIMEOUT_MS;
    let analysisCompleted = false;
    let finalStatus = "";
    let conviction = "";

    while (Date.now() < deadline) {
      await sleep(ANALYSIS_POLL_INTERVAL_MS);

      try {
        const run = await getAnalysisRun(runId);
        if (!run) continue;

        if (run.status === "COMPLETED" || run.status === "REVIEW") {
          analysisCompleted = true;
          finalStatus = run.status;
          conviction = run.convictionRating ?? "";
          break;
        }
        if (run.status === "FAILED" || run.status === "CANCELLED") {
          finalStatus = run.status;
          break;
        }
      } catch {
        // DB hiccup — retry
      }
    }

    if (!analysisCompleted) {
      results.push({
        symbol,
        step: "analysis",
        success: false,
        runId,
        detail: finalStatus
          ? `Analysis ended with status: ${finalStatus}`
          : "Analysis timed out",
      });
      continue;
    }

    console.log(
      `[auto-trade] ${symbol}: analysis complete — conviction=${conviction} status=${finalStatus}`
    );

    // Step 3: Check conviction — only draft proposal for BUY or STRONG_BUY
    const DRAFTABLE = new Set(["BUY", "STRONG_BUY"]);
    if (!DRAFTABLE.has(conviction)) {
      results.push({
        symbol,
        step: "conviction-check",
        success: true,
        runId,
        conviction,
        detail: `Conviction is ${conviction} — no proposal drafted (need BUY or STRONG_BUY)`,
      });
      continue;
    }

    // Step 4: Draft proposal
    let proposalId: string;
    try {
      const draftResult = await draftProposalFromAnalysisRun(runId);
      proposalId = draftResult.proposalId;
      console.log(
        `[auto-trade] ${symbol}: proposal drafted (id=${proposalId})`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Draft failed";
      results.push({
        symbol,
        step: "draft-proposal",
        success: false,
        runId,
        conviction,
        detail: message,
      });
      continue;
    }

    // Step 5: Auto-approve (paper mode only — already gated at route level)
    try {
      const approveResult = await approveProposal(
        String(proposalId),
        "bot-mode-auto"
      );

      if (approveResult.success) {
        console.log(
          `[auto-trade] ${symbol}: proposal ${proposalId} approved and order submitted`
        );
        results.push({
          symbol,
          step: "complete",
          success: true,
          runId,
          conviction,
          proposalId,
          detail: "Analysis → proposal → approved → order submitted",
        });
      } else {
        results.push({
          symbol,
          step: "approve",
          success: false,
          runId,
          conviction,
          proposalId,
          detail: approveResult.error ?? "Approval failed",
        });
      }
    } catch (err) {
      results.push({
        symbol,
        step: "approve",
        success: false,
        runId,
        conviction,
        proposalId,
        detail: err instanceof Error ? err.message : "Approve failed",
      });
    }
  }

  console.log(
    `[auto-trade] Pipeline complete. Results: ${JSON.stringify(
      results.map((r) => `${r.symbol}:${r.step}:${r.success}`)
    )}`
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
