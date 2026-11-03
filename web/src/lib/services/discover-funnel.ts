/**
 * Discover Phase E1–E3 — funnel counts and setup-type outcomes for linked proposals.
 */

import { db } from "@/lib/db";
import {
  discoverCandidates,
  proposals,
  positions,
} from "@/db/schema";
import { eq, sql } from "drizzle-orm";

export interface DiscoverFunnelStats {
  stages: {
    WATCHLIST: number;
    ON_DECK: number;
    ACTIONABLE: number;
    EXECUTED: number;
    REJECTED: number;
  };
  linkedProposals: number;
  linkedClosedPositions: number;
  bySetupType: Array<{
    setupType: string;
    executed: number;
    closed: number;
    wins: number;
    winRate: number | null;
  }>;
}

export async function computeDiscoverFunnel(): Promise<DiscoverFunnelStats> {
  const stages = {
    WATCHLIST: 0,
    ON_DECK: 0,
    ACTIONABLE: 0,
    EXECUTED: 0,
    REJECTED: 0,
  };

  const allCandidates = await db
    .select({ stage: discoverCandidates.stage })
    .from(discoverCandidates);

  for (const row of allCandidates) {
    const stage = row.stage;
    if (stage === "WATCHLIST") stages.WATCHLIST += 1;
    else if (stage === "ON_DECK") stages.ON_DECK += 1;
    else if (stage === "ACTIONABLE") stages.ACTIONABLE += 1;
    else if (stage === "EXECUTED") stages.EXECUTED += 1;
    else if (stage === "REJECTED") stages.REJECTED += 1;
  }

  // Raw SQL column — avoids drizzle column-ref issues if schema HMR is stale
  const linkedProps = await db
    .select({
      proposalId: proposals.proposalId,
      setupType: proposals.setupType,
    })
    .from(proposals)
    .where(sql`discover_candidate_id is not null`);

  const linkedProposals = linkedProps.length;
  const linkedIds = new Set(linkedProps.map((p) => p.proposalId));

  const closedPositions = await db
    .select({
      proposalId: positions.proposalId,
      setupType: positions.setupType,
      rMultiple: positions.rMultiple,
    })
    .from(positions)
    .where(eq(positions.status, "CLOSED"));

  const closed = closedPositions.filter(
    (p) => p.proposalId && linkedIds.has(p.proposalId)
  );

  const bySetup = new Map<
    string,
    { executed: number; closed: number; wins: number }
  >();

  for (const p of linkedProps) {
    const key = p.setupType || "UNKNOWN";
    const cur = bySetup.get(key) ?? { executed: 0, closed: 0, wins: 0 };
    cur.executed += 1;
    bySetup.set(key, cur);
  }
  for (const pos of closed) {
    const key = pos.setupType || "UNKNOWN";
    const cur = bySetup.get(key) ?? { executed: 0, closed: 0, wins: 0 };
    cur.closed += 1;
    const r = pos.rMultiple != null ? parseFloat(String(pos.rMultiple)) : 0;
    if (r > 0) cur.wins += 1;
    bySetup.set(key, cur);
  }

  const bySetupType = Array.from(bySetup.entries()).map(([setupType, v]) => ({
    setupType,
    executed: v.executed,
    closed: v.closed,
    wins: v.wins,
    winRate: v.closed > 0 ? Math.round((v.wins / v.closed) * 1000) / 10 : null,
  }));

  return {
    stages,
    linkedProposals,
    linkedClosedPositions: closed.length,
    bySetupType,
  };
}
