/**
 * GET /api/pipeline/activity — unified pipeline activity timeline
 *
 * Aggregates recent events from scan_runs, analysis_runs, proposals, orders,
 * and reconciliation_runs into a single chronological feed.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { db } from "@/lib/db";
import {
  scanRuns,
  analysisRuns,
  proposals,
  orders,
  reconciliationRuns,
} from "@/db/schema";
import { desc, sql } from "drizzle-orm";

interface ActivityEvent {
  id: string;
  type: "scan" | "analysis" | "proposal" | "order" | "reconciliation";
  timestamp: string;
  status: string;
  symbol?: string;
  detail: string;
  metadata?: Record<string, unknown>;
}

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const url = new URL(req.url);
  const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "50", 10), 200);

  try {
    const [scans, analyses, props, ords, recons] = await Promise.all([
      db
        .select({
          scanId: scanRuns.scanId,
          status: scanRuns.status,
          regime: scanRuns.regime,
          candidateCount: scanRuns.candidateCount,
          qualifiedCount: scanRuns.qualifiedCount,
          triggeredBy: scanRuns.triggeredBy,
          durationMs: scanRuns.scanDurationMs,
          startedAt: scanRuns.startedAt,
          completedAt: scanRuns.completedAt,
        })
        .from(scanRuns)
        .orderBy(desc(scanRuns.startedAt))
        .limit(limit),

      db
        .select({
          runId: analysisRuns.runId,
          symbol: analysisRuns.symbol,
          status: analysisRuns.status,
          convictionRating: analysisRuns.convictionRating,
          completedPhases: analysisRuns.completedPhases,
          proposalId: analysisRuns.proposalId,
          startedAt: analysisRuns.startedAt,
          completedAt: analysisRuns.completedAt,
        })
        .from(analysisRuns)
        .orderBy(desc(analysisRuns.startedAt))
        .limit(limit),

      db
        .select({
          proposalId: proposals.proposalId,
          symbol: proposals.symbol,
          status: proposals.status,
          side: proposals.side,
          setupType: proposals.setupType,
          riskGateDecision: proposals.riskGateDecision,
          convictionRating: proposals.convictionRating,
          analysisMetadata: proposals.analysisMetadata,
          createdAt: proposals.createdAt,
        })
        .from(proposals)
        .orderBy(desc(proposals.createdAt))
        .limit(limit),

      db
        .select({
          clientOrderId: orders.clientOrderId,
          symbol: orders.symbol,
          status: orders.status,
          side: orders.side,
          bracketRole: orders.bracketRole,
          quantity: orders.quantity,
          createdAt: orders.createdAt,
          filledAt: orders.filledAt,
        })
        .from(orders)
        .orderBy(desc(orders.createdAt))
        .limit(limit),

      db
        .select()
        .from(reconciliationRuns)
        .orderBy(desc(reconciliationRuns.runAt))
        .limit(20),
    ]);

    const events: ActivityEvent[] = [];

    for (const s of scans) {
      const detail =
        s.status === "COMPLETED"
          ? `Found ${s.qualifiedCount ?? 0} qualified of ${s.candidateCount ?? 0} candidates (${s.regime ?? "unknown"} regime)`
          : s.status === "NO_TRADE"
            ? `No trade conditions — ${s.regime ?? "unknown"} regime`
            : s.status === "RUNNING"
              ? "Scan in progress..."
              : `Scan failed`;

      events.push({
        id: `scan-${s.scanId}`,
        type: "scan",
        timestamp: new Date(s.startedAt).toISOString(),
        status: s.status,
        detail,
        metadata: {
          scanId: s.scanId,
          regime: s.regime,
          candidateCount: s.candidateCount,
          qualifiedCount: s.qualifiedCount,
          durationMs: s.durationMs,
          triggeredBy: s.triggeredBy,
          completedAt: s.completedAt ? new Date(s.completedAt).toISOString() : null,
        },
      });
    }

    for (const a of analyses) {
      const durationMs =
        a.completedAt && a.startedAt
          ? new Date(a.completedAt).getTime() - new Date(a.startedAt).getTime()
          : null;
      const phases = a.completedPhases?.length ?? 0;
      const detail =
        a.status === "COMPLETED"
          ? `${a.convictionRating ?? "N/A"} conviction (${phases} phases${durationMs ? `, ${Math.round(durationMs / 1000)}s` : ""})`
          : a.status === "RUNNING"
            ? `Running — ${phases} phases complete`
            : `${a.status}`;

      events.push({
        id: `analysis-${a.runId}`,
        type: "analysis",
        timestamp: new Date(a.startedAt).toISOString(),
        status: a.status,
        symbol: a.symbol,
        detail,
        metadata: {
          runId: a.runId,
          convictionRating: a.convictionRating,
          completedPhases: a.completedPhases,
          proposalId: a.proposalId,
          durationMs,
        },
      });
    }

    for (const p of props) {
      const meta = p.analysisMetadata as Record<string, unknown> | null;
      const source = meta?.source === "discover_auto_propose" ? "auto" : "manual";
      const detail = `${p.side} ${p.setupType} — ${p.riskGateDecision ?? "N/A"} gate — ${source} (${p.convictionRating ?? "N/A"})`;

      events.push({
        id: `proposal-${p.proposalId}`,
        type: "proposal",
        timestamp: new Date(p.createdAt).toISOString(),
        status: p.status,
        symbol: p.symbol,
        detail,
        metadata: {
          proposalId: p.proposalId,
          riskGateDecision: p.riskGateDecision,
          source,
          convictionRating: p.convictionRating,
        },
      });
    }

    for (const o of ords) {
      const detail = `${o.side} ${o.quantity} × ${o.bracketRole}`;

      events.push({
        id: `order-${o.clientOrderId}`,
        type: "order",
        timestamp: new Date(o.createdAt).toISOString(),
        status: o.status,
        symbol: o.symbol,
        detail,
        metadata: {
          clientOrderId: o.clientOrderId,
          bracketRole: o.bracketRole,
          filledAt: o.filledAt ? new Date(o.filledAt).toISOString() : null,
        },
      });
    }

    for (const r of recons) {
      const allMatch = r.positionsMatch && r.ordersMatch && r.cashMatch;
      const mismatches = [
        !r.positionsMatch && "positions",
        !r.ordersMatch && "orders",
        !r.cashMatch && "cash",
      ].filter(Boolean);
      const detail = allMatch
        ? `All matched (${r.runType})`
        : `Mismatches: ${mismatches.join(", ")} (${r.runType})`;

      events.push({
        id: `recon-${r.id}`,
        type: "reconciliation",
        timestamp: new Date(r.runAt).toISOString(),
        status: allMatch ? "MATCHED" : "MISMATCH",
        detail,
        metadata: {
          runType: r.runType,
          positionsMatch: r.positionsMatch,
          ordersMatch: r.ordersMatch,
          cashMatch: r.cashMatch,
          discrepancies: r.discrepancies,
        },
      });
    }

    events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const counts = {
      scans: scans.length,
      analyses: analyses.length,
      proposals: props.length,
      orders: ords.length,
      reconciliations: recons.length,
    };

    return NextResponse.json({ events: events.slice(0, limit), counts });
  } catch (err) {
    console.error("[pipeline] Activity fetch error:", err);
    return NextResponse.json(
      { error: "Failed to fetch pipeline activity" },
      { status: 500 }
    );
  }
}
