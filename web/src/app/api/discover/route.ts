/**
 * GET  /api/discover — latest scan run + candidates
 * POST /api/discover — submit scan results (agent writes here)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getLatestScanWithCandidates,
  failScanRun,
  submitScanResults,
} from "@/lib/services/discovery-service";

const STALE_SCAN_MS = 10 * 60 * 1000; // 10 minutes

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    let { scan, candidates } = await getLatestScanWithCandidates();

    // Auto-expire stale RUNNING scans — prevents the UI from showing
    // "scanning" forever when the agent fails silently.
    if (scan && scan.status === "RUNNING") {
      const age = Date.now() - new Date(scan.startedAt).getTime();
      if (age > STALE_SCAN_MS) {
        scan = await failScanRun(
          scan.scanId,
          "Scan timed out — the agent did not respond in time. Try again."
        );
      }
    }

    return NextResponse.json({ scan, candidates });
  } catch (err) {
    console.error("[discover] GET error:", err);
    return NextResponse.json(
      { error: "Failed to load discovery data" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();

    if (!body.status) {
      return NextResponse.json(
        { error: "Missing required field: status" },
        { status: 400 }
      );
    }

    const validStatuses = ["COMPLETED", "FAILED", "NO_TRADE"];
    if (!validStatuses.includes(body.status)) {
      return NextResponse.json(
        { error: `status must be one of: ${validStatuses.join(", ")}` },
        { status: 400 }
      );
    }

    if (body.status === "COMPLETED" && (!body.candidates || body.candidates.length === 0)) {
      return NextResponse.json(
        { error: "COMPLETED scan must include at least one candidate" },
        { status: 400 }
      );
    }

    if (body.candidates) {
      for (const c of body.candidates) {
        if (!c.symbol || typeof c.score !== "number" || typeof c.rank !== "number" || !c.setupType) {
          return NextResponse.json(
            { error: "Each candidate requires: symbol, score, rank, setupType" },
            { status: 400 }
          );
        }
      }
    }

    const result = await submitScanResults({
      status: body.status,
      regime: body.regime,
      noTradeReason: body.noTradeReason,
      triggeredBy: body.triggeredBy ?? "agent",
      candidates: body.candidates,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("[discover] POST error:", err);
    return NextResponse.json(
      { error: "Failed to submit scan results" },
      { status: 500 }
    );
  }
}
