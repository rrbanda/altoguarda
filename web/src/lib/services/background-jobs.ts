/**
 * Background Jobs — periodic tasks that run in the Next.js process
 *
 * Registered on first API request (via instrumentation or lazy init).
 * - Reconciliation: every 60s during market hours
 * - Watchlist evaluation: every 30s
 * - Proposal/approval expiry: every 60s
 * - Settlement scan: every 120s
 * - Briefing generation: every 3600s (if Hermes is configured)
 * - Bot auto-approve: every 30s (if PAPER_AUTO_APPROVE=true)
 */

import { runPeriodicReconciliation } from "./reconciliation";
import { evaluateWatchlistAlerts } from "./watchlist-service";
import { expireStaleProposals, approveProposal } from "./proposal-service";
import { recordCronRun, recordFreshness } from "./health-service";
import { runSettlementScan } from "./settlement-service";
import { listBriefings, createBriefing } from "./briefing-service";
import { autoPromoteNearPivot, autoPromoteToActionable, autoCreateProposals } from "./discover-auto-promote";
import { enqueuePipelineCandidates } from "./bot-analysis-queue";
import { captureRiskSnapshot } from "./risk-snapshot";
import { checkTimeStops } from "./time-stop-checker";
import { getTradingPlan } from "./trading-plan-service";
import { isMechanical } from "@/lib/strategy-templates";
import type { BriefingType } from "./briefing-service";
import { db } from "@/lib/db";
import { HERMES_PROMPTS } from "@/lib/hermes-prompts.config";
import { proposals } from "@/db/schema";
import { eq, and, lt } from "drizzle-orm";

let initialized = false;
const intervals: NodeJS.Timeout[] = [];

function envMs(key: string, fallbackSeconds: number): number {
  const v = process.env[key];
  if (!v) return fallbackSeconds * 1000;
  const n = parseInt(v, 10);
  return isNaN(n) ? fallbackSeconds * 1000 : n * 1000;
}

/** Initialize background jobs (idempotent) */
export function initBackgroundJobs(): void {
  if (initialized) return;
  initialized = true;

  const reconIntervalMs = envMs("BG_RECONCILIATION_INTERVAL_S", 60);
  const watchlistIntervalMs = envMs("BG_WATCHLIST_INTERVAL_S", 30);
  const expiryIntervalMs = envMs("BG_PROPOSAL_EXPIRY_INTERVAL_S", 60);
  const settlementIntervalMs = envMs("BG_SETTLEMENT_INTERVAL_S", 120);

  console.log(
    `[background] Starting core jobs (recon=${reconIntervalMs / 1000}s, watchlist=${watchlistIntervalMs / 1000}s, expiry=${expiryIntervalMs / 1000}s, settlement=${settlementIntervalMs / 1000}s)`
  );

  // A restart leaves the PostgreSQL gate as it was. Run once now so a clean
  // book opens without waiting a full interval, and a critical book closes now.
  void (async () => {
    try {
      await runPeriodicReconciliation();
      await recordCronRun("reconciliation", "OK", reconIntervalMs / 1000);
    } catch (err) {
      console.error("[background] Initial reconciliation error:", err);
      await recordCronRun("reconciliation", "ERROR", reconIntervalMs / 1000);
    }
  })();

  // Reconciliation
  intervals.push(
    setInterval(async () => {
      try {
        await runPeriodicReconciliation();
        await recordCronRun("reconciliation", "OK", reconIntervalMs / 1000);
        await recordFreshness("reconciliation");
      } catch (err) {
        console.error("[background] Reconciliation error:", err);
        await recordCronRun("reconciliation", "ERROR", reconIntervalMs / 1000);
      }
    }, reconIntervalMs)
  );

  // Watchlist evaluation
  intervals.push(
    setInterval(async () => {
      try {
        await evaluateWatchlistAlerts();
        await recordCronRun("watchlist_eval", "OK", watchlistIntervalMs / 1000);
        await recordFreshness("watchlist");
      } catch (err) {
        console.error("[background] Watchlist eval error:", err);
        await recordCronRun(
          "watchlist_eval",
          "ERROR",
          watchlistIntervalMs / 1000
        );
      }
    }, watchlistIntervalMs)
  );

  // Proposal/approval expiry
  intervals.push(
    setInterval(async () => {
      try {
        const expired = await expireStaleProposals();
        if (expired > 0) {
          console.log(`[background] Expired ${expired} proposals`);
        }
        await recordCronRun("proposal_expiry", "OK", expiryIntervalMs / 1000);
      } catch (err) {
        console.error("[background] Proposal expiry error:", err);
        await recordCronRun(
          "proposal_expiry",
          "ERROR",
          expiryIntervalMs / 1000
        );
      }
    }, expiryIntervalMs)
  );

  // Settlement scan — find closed positions, create PENDING reflections, trigger agent
  intervals.push(
    setInterval(async () => {
      try {
        const result = await runSettlementScan();
        if (result.reflectionsCreated > 0) {
          console.log(
            `[background] Settlement: created ${result.reflectionsCreated} reflections, triggered ${result.agentTriggered} agent calls`
          );
        }
        await recordCronRun("settlement", "OK", settlementIntervalMs / 1000);
      } catch (err) {
        console.error("[background] Settlement scan error:", err);
        await recordCronRun("settlement", "ERROR", settlementIntervalMs / 1000);
      }
    }, settlementIntervalMs)
  );

  // Time stop enforcement — alert on positions exceeding max hold days
  const timeStopIntervalMs = envMs("BG_TIME_STOP_INTERVAL_S", 300);
  console.log(
    `[background] Time stop enforcement enabled (interval=${timeStopIntervalMs / 1000}s)`
  );
  intervals.push(
    setInterval(async () => {
      const hour = currentETHour();
      if (hour < 9 || hour > 16) return;

      try {
        const alerts = await checkTimeStops();
        if (alerts.length > 0) {
          console.log(
            `[background] Time stop alerts: ${alerts.map((a) => `${a.symbol}(${a.daysHeld}d/${a.timeStopDays}d)`).join(", ")}`
          );
        }
        await recordCronRun("time_stop_check", "OK", timeStopIntervalMs / 1000);
      } catch (err) {
        console.error("[background] Time stop check error:", err);
        await recordCronRun("time_stop_check", "ERROR", timeStopIntervalMs / 1000);
      }
    }, timeStopIntervalMs)
  );

  // Discover auto-promote — bridge near-pivot candidates to watchlist
  const autoPromoteIntervalMs = envMs("BG_AUTO_PROMOTE_INTERVAL_S", 300);
  intervals.push(
    setInterval(async () => {
      const hour = currentETHour();
      if (hour < 8 || hour > 16) return;

      try {
        const promoted = await autoPromoteNearPivot();
        if (promoted.length > 0) {
          console.log(
            `[background] Auto-promoted ${promoted.length} candidates: ${promoted.map((p) => p.symbol).join(", ")}`
          );
        }
        await recordCronRun("auto_promote", "OK", autoPromoteIntervalMs / 1000);
      } catch (err) {
        console.error("[background] Auto-promote error:", err);
        await recordCronRun("auto_promote", "ERROR", autoPromoteIntervalMs / 1000);
      }
    }, autoPromoteIntervalMs)
  );

  // Discover evaluation cycle — rehydrate, classify, auto-promote ON_DECK → ACTIONABLE, auto-propose
  const discoverEvalIntervalMs = envMs("BG_DISCOVER_EVAL_INTERVAL_S", 900);
  console.log(
    `[background] Discover evaluation cycle enabled (interval=${discoverEvalIntervalMs / 1000}s)`
  );
  intervals.push(
    setInterval(async () => {
      const hour = currentETHour();
      if (hour < 8 || hour > 16) return;

      try {
        const evalResult = await autoPromoteToActionable();
        const proposalResult = await autoCreateProposals();

        // Queue promoted candidates for bot analysis
        const botEnqueued = await enqueuePipelineCandidates().catch((err) => {
          console.warn("[background] Bot analysis enqueue error:", err);
          return 0;
        });

        const actions = [
          ...evalResult.promoted.map((p) => `↑${p.symbol}`),
          ...evalResult.demoted.map((d) => `↓${d.symbol}`),
          ...evalResult.rejected.map((r) => `✕${r.symbol}`),
          ...proposalResult.map((p) => `→${p.symbol}`),
          ...(botEnqueued > 0 ? [`🔬${botEnqueued} queued for analysis`] : []),
        ];
        if (actions.length > 0) {
          console.log(`[background] Discover eval: ${actions.join(", ")}`);
        }
        await recordCronRun("discover_eval", "OK", discoverEvalIntervalMs / 1000);
      } catch (err) {
        console.error("[background] Discover eval error:", err);
        await recordCronRun("discover_eval", "ERROR", discoverEvalIntervalMs / 1000);
      }
    }, discoverEvalIntervalMs)
  );

  // Risk snapshot — capture portfolio risk state for trend charts
  const riskSnapshotIntervalMs = envMs("BG_RISK_SNAPSHOT_INTERVAL_S", 900);
  console.log(
    `[background] Risk snapshots enabled (interval=${riskSnapshotIntervalMs / 1000}s)`
  );
  intervals.push(
    setInterval(async () => {
      const hour = currentETHour();
      if (hour < 8 || hour > 16) return;

      try {
        const result = await captureRiskSnapshot();
        const changes = [
          ...result.breakerChanges.map((c) => `${c.name}:${c.from}→${c.to}`),
          ...(result.regimeChanged ? [`regime→${result.regime}`] : []),
        ];
        if (changes.length > 0) {
          console.log(`[background] Risk snapshot: ${changes.join(", ")}`);
        }
        await recordCronRun("risk_snapshot", "OK", riskSnapshotIntervalMs / 1000);
      } catch (err) {
        console.error("[background] Risk snapshot error:", err);
        await recordCronRun("risk_snapshot", "ERROR", riskSnapshotIntervalMs / 1000);
      }
    }, riskSnapshotIntervalMs)
  );

  // Briefing generation — only if Hermes is configured
  if (process.env.HERMES_API_URL && process.env.HERMES_API_KEY) {
    const briefingIntervalMs = envMs("BG_BRIEFING_INTERVAL_S", 3600);
    console.log(
      `[background] Briefing generation enabled (interval=${briefingIntervalMs / 1000}s)`
    );

    intervals.push(
      setInterval(async () => {
        try {
          await runBriefingGeneration();
          await recordCronRun("briefing_gen", "OK", briefingIntervalMs / 1000);
        } catch (err) {
          console.error("[background] Briefing generation error:", err);
          await recordCronRun("briefing_gen", "ERROR", briefingIntervalMs / 1000);
        }
      }, briefingIntervalMs)
    );
  }

  // Bot auto-approve — only in PAPER mode with PAPER_AUTO_APPROVE=true
  if (
    process.env.PAPER_AUTO_APPROVE === "true" &&
    (process.env.TRADING_MODE ?? "PAPER") !== "LIVE"
  ) {
    const autoApproveIntervalMs = envMs("BG_AUTO_APPROVE_INTERVAL_S", 30);
    console.log(
      `[background] Bot auto-approve enabled (interval=${autoApproveIntervalMs / 1000}s)`
    );

    intervals.push(
      setInterval(async () => {
        const hour = currentETHour();
        if (hour < 9 || hour > 16) return;

        try {
          const approved = await runBotAutoApprove();
          if (approved > 0) {
            console.log(`[background] Bot auto-approved ${approved} proposals`);
          }
          await recordCronRun("bot_auto_approve", "OK", autoApproveIntervalMs / 1000);
        } catch (err) {
          console.error("[background] Bot auto-approve error:", err);
          await recordCronRun("bot_auto_approve", "ERROR", autoApproveIntervalMs / 1000);
        }
      }, autoApproveIntervalMs)
    );
  }

  // Mechanical strategy auto-scan during market hours
  const mechanicalScanMs = envMs("BG_MECHANICAL_SCAN_INTERVAL_S", 3600);
  intervals.push(
    setInterval(async () => {
      const hour = currentETHour();
      if (hour < 9 || hour > 16) return;

      try {
        const plan = await getTradingPlan().catch(() => null);
        if (!plan || !isMechanical(plan.automationLevel ?? "assisted")) return;

        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `http://127.0.0.1:${process.env.PORT || 3456}`;
        const apiKey = process.env.AGENT_API_KEY ?? process.env.API_KEY ?? "";

        const scanResp = await fetch(`${baseUrl}/api/discover/scan`, {
          method: "POST",
          headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
        });

        if (scanResp.ok) {
          console.log("[background] Mechanical auto-scan triggered");
          // After scan, queue new candidates for bot analysis
          setTimeout(async () => {
            try {
              const enqueued = await enqueuePipelineCandidates();
              if (enqueued > 0) {
                console.log(`[background] Post-scan: queued ${enqueued} for bot analysis`);
              }
            } catch (err) {
              console.warn("[background] Post-scan bot analysis enqueue error:", err);
            }
          }, 30_000); // Wait 30s for scan to finish populating candidates
        } else {
          console.warn(`[background] Mechanical auto-scan returned ${scanResp.status}`);
        }
        await recordCronRun("mechanical_scan", "OK", mechanicalScanMs / 1000);
      } catch (err) {
        console.error("[background] Mechanical auto-scan error:", err);
        await recordCronRun("mechanical_scan", "ERROR", mechanicalScanMs / 1000);
      }
    }, mechanicalScanMs)
  );

  console.log("[background] Background jobs started");
}

/** Get current ET hour (0-23) */
function currentETHour(): number {
  const now = new Date();
  const et = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    hour12: false,
  }).format(now);
  return parseInt(et, 10);
}

/** Get today's date as YYYY-MM-DD in ET */
function todayET(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
  }).format(new Date());
}

/** Check whether a briefing of the given type exists for today */
async function briefingExistsForToday(type: BriefingType): Promise<boolean> {
  const today = todayET();
  const existing = await listBriefings({ type, from: today, to: today, limit: 1 });
  return existing.length > 0;
}

/** Degraded-mode fallback — Hermes crons are the primary briefing source. */
async function generateBriefing(type: BriefingType): Promise<void> {
  const apiUrl = process.env.HERMES_API_URL;
  const apiKey = process.env.HERMES_API_KEY;
  if (!apiUrl || !apiKey) return;

  const isMorning = type === "MORNING";
  const userPrompt = isMorning
    ? HERMES_PROMPTS.briefing.morningUser
    : HERMES_PROMPTS.briefing.eodUser;

  const res = await fetch(`${apiUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.HERMES_MODEL ?? "altoguarda-paper",
      messages: [
        {
          role: "system",
          content: HERMES_PROMPTS.briefing.system(
            process.env.TRADING_MODE ?? "PAPER",
            type.toLowerCase(),
          ),
        },
        { role: "user", content: userPrompt },
      ],
      stream: false,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    throw new Error(`Hermes briefing request failed: ${res.status}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content ?? "";

  let parsed: { summary?: string; sections?: Array<{ title: string; content: string }>; actionItems?: string[] };
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { summary: content, sections: [] };
  } catch {
    parsed = { summary: content, sections: [{ title: "Full Response", content }] };
  }

  await createBriefing({
    type,
    targetDate: todayET(),
    summary: parsed.summary ?? `Auto-generated ${type.toLowerCase()} briefing`,
    sections: parsed.sections ?? [{ title: "Summary", content: parsed.summary ?? content }],
    actionItems: parsed.actionItems ?? [],
    metadata: { generatedBy: "background-job", hermesModel: process.env.HERMES_MODEL ?? "altoguarda-paper" },
  });

  console.log(`[background] Generated ${type} briefing for ${todayET()}`);
}

/** Run briefing generation — check what's needed and generate */
async function runBriefingGeneration(): Promise<void> {
  const hour = currentETHour();

  // Morning briefing: generate after 7:00 ET
  if (hour >= 7 && !(await briefingExistsForToday("MORNING"))) {
    await generateBriefing("MORNING");
  }

  // EOD briefing: generate after 16:15 ET (hour >= 16 is close enough)
  if (hour >= 16 && !(await briefingExistsForToday("EOD"))) {
    await generateBriefing("EOD");
  }
}

/** Run bot auto-approve — approve mature PENDING proposals from discover pipeline.
 * Only approves proposals originating from autoCreateProposals() (source=discover_auto_propose).
 * Proposals from the auto-trade pipeline are approved inline and should not be re-approved here.
 */
async function runBotAutoApprove(): Promise<number> {
  const delayS = parseInt(process.env.BOT_APPROVE_DELAY_S ?? "30", 10);
  const cutoff = new Date(Date.now() - delayS * 1000);

  const pending = await db
    .select({
      proposalId: proposals.proposalId,
      analysisMetadata: proposals.analysisMetadata,
    })
    .from(proposals)
    .where(
      and(
        eq(proposals.status, "PENDING"),
        lt(proposals.createdAt, cutoff)
      )
    );

  let approved = 0;
  for (const p of pending) {
    const meta = p.analysisMetadata as Record<string, unknown> | null;
    const source = meta?.source;
    if (source !== "discover_auto_propose" && source !== "discover_execute") continue;

    try {
      const result = await approveProposal(p.proposalId, "bot-mode-auto");
      if (result.success) {
        approved++;
      } else {
        console.warn(
          `[background] Bot auto-approve failed for ${p.proposalId}: ${result.error}`
        );
      }
    } catch (err) {
      console.error(
        `[background] Bot auto-approve error for ${p.proposalId}:`,
        err
      );
    }
  }

  return approved;
}

/** Stop all background jobs (for graceful shutdown) */
export function stopBackgroundJobs(): void {
  for (const interval of intervals) {
    clearInterval(interval);
  }
  intervals.length = 0;
  initialized = false;
  console.log("[background] Background jobs stopped");
}
