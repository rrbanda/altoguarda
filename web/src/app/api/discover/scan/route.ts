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

export const dynamic = "force-dynamic";
import { createScanRun, getLatestScan } from "@/lib/services/discovery-service";

/** Read at request time — not module scope — so runtime env is used */
function hermesApiUrl() { return process.env.HERMES_API_URL ?? ""; }
function hermesApiKey() { return process.env.HERMES_API_KEY ?? ""; }
function hermesModel() { return process.env.HERMES_MODEL ?? "altoguarda-paper"; }

const SCAN_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes between scans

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

export async function POST(req: NextRequest) {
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

  // Fire-and-forget: send the scan prompt to the agent
  triggerAgentScan().catch((err) => {
    console.error("[discover/scan] Agent trigger failed:", err);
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
    signal: AbortSignal.timeout(120_000),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => "");
    throw new Error(`Agent responded ${resp.status}: ${body.slice(0, 200)}`);
  }
}
