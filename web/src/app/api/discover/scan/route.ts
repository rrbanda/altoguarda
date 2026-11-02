/**
 * POST /api/discover/scan — trigger a new market scan via the Hermes agent
 *
 * Sends a "run market scan" prompt to the agent's chat completions API.
 * The agent runs the scan-market skill which POSTs results back to
 * POST /api/discover when complete. This endpoint returns immediately
 * with the scan run ID so the UI can poll for status.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  createScanRun,
  failScanRun,
  getLatestScan,
} from "@/lib/services/discovery-service";
import { getBroker } from "@/lib/broker";

/** Read at request time — not module scope — so runtime env is used */
function hermesApiUrl() {
  return process.env.HERMES_API_URL ?? "";
}
function hermesApiKey() {
  return process.env.HERMES_API_KEY ?? "";
}
function hermesModel() {
  return process.env.HERMES_MODEL ?? "altoguarda-paper";
}

const SCAN_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes between scans
const AGENT_TIMEOUT_MS = 300_000; // 5 minutes for a full scan

const SCAN_PROMPT = `Run a market scan now. Use the scan-market skill to identify swing-trade candidates. After scanning, POST the results to the web dashboard's /api/discover endpoint using the ALTOGUARDA_API_URL and ALTOGUARDA_API_KEY. Format the POST body as:
{
  "status": "COMPLETED" (or "NO_TRADE" if no valid setups),
  "regime": "<current regime>",
  "noTradeReason": "<if NO_TRADE>",
  "triggeredBy": "user",
  "candidates": [
    {
      "symbol": "AAPL",
      "companyName": "Apple Inc.",
      "score": 85,
      "rank": 1,
      "setupType": "VCP",
      "currentPrice": 175.50,
      "entryZone": "$173-$176",
      "stopArea": "$168",
      "targetArea": "$190",
      "rewardToRisk": 2.8,
      "volumeSignal": "ACCUMULATION",
      "relativeStrength": 88,
      "sector": "Technology",
      "earningsDays": 45,
      "scansMatched": ["VCP", "RS_LEADER"],
      "riskNote": "Near all-time high",
      "trendStatus": "Strong uptrend, above all major MAs"
    }
  ]
}`;

export async function POST(_req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  if (!hermesApiUrl() || !hermesApiKey()) {
    return NextResponse.json(
      {
        error: "Agent not configured",
        detail:
          "HERMES_API_URL and HERMES_API_KEY must be set to trigger scans.",
      },
      { status: 503 }
    );
  }

  // Check if market is open — scanning with stale weekend data is unreliable
  try {
    const broker = getBroker();
    if (broker.getMarketClock) {
      const clock = await broker.getMarketClock();
      if (!clock.is_open) {
        const nextOpen = new Date(clock.next_open);
        const formatter = new Intl.DateTimeFormat("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZone: "America/New_York",
          timeZoneName: "short",
        });
        return NextResponse.json(
          {
            error: "Market is closed",
            detail: `Scans require live market data. The market is currently closed. Next open: ${formatter.format(nextOpen)}.`,
            nextOpen: clock.next_open,
          },
          { status: 422 }
        );
      }
    }
  } catch (err) {
    // If we can't check the clock, allow the scan — fail open
    console.warn("[discover/scan] Market clock check failed, proceeding:", err);
  }

  // Cooldown check
  const latest = await getLatestScan();
  if (latest) {
    const elapsed = Date.now() - new Date(latest.startedAt).getTime();
    if (elapsed < SCAN_COOLDOWN_MS && latest.status === "RUNNING") {
      return NextResponse.json(
        {
          error: "Scan already in progress",
          scanId: latest.scanId,
          startedAt: latest.startedAt,
        },
        { status: 409 }
      );
    }
  }

  // Create a scan run to track status
  const run = await createScanRun("user");

  // Fire-and-forget: send the scan prompt to the agent.
  // On failure, mark the run as FAILED so the UI doesn't show "scanning" forever.
  triggerAgentScan().catch(async (err) => {
    console.error("[discover/scan] Agent trigger failed:", err);
    try {
      await failScanRun(
        run.scanId,
        err instanceof Error ? err.message : "Agent scan failed"
      );
    } catch (dbErr) {
      console.error("[discover/scan] Failed to mark scan as failed:", dbErr);
    }
  });

  return NextResponse.json(
    {
      scanId: run.scanId,
      status: "RUNNING",
      message: "Scan triggered. The agent is running market scans.",
    },
    { status: 202 }
  );
}

async function triggerAgentScan() {
  const resp = await fetch(`${hermesApiUrl()}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${hermesApiKey()}`,
    },
    body: JSON.stringify({
      model: hermesModel(),
      messages: [
        {
          role: "system",
          content:
            "You are the Altoguarda trading assistant. Execute the requested task precisely.",
        },
        { role: "user", content: SCAN_PROMPT },
      ],
      stream: false,
    }),
    signal: AbortSignal.timeout(AGENT_TIMEOUT_MS),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => "");
    throw new Error(`Agent responded ${resp.status}: ${body.slice(0, 200)}`);
  }
}
