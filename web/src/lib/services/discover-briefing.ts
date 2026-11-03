/**
 * Discover Phase B2 — deterministic pipeline briefing deltas.
 * Refs: feature-discovery.md Phase B2
 */

import { getActiveCandidates, getPipelineCounts } from "@/lib/services/candidate-service";
import { db } from "@/lib/db";
import { briefings } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export interface DiscoverBriefingItem {
  id: number;
  symbol: string;
  note: string;
  stage: string;
  distanceToPivotPct?: number | null;
  earningsDays?: number | null;
}

export interface DiscoverBriefing {
  generatedAt: string;
  counts: Record<string, number>;
  newQualified: DiscoverBriefingItem[];
  approachingPivot: DiscoverBriefingItem[];
  deteriorating: DiscoverBriefingItem[];
  earningsRisk: DiscoverBriefingItem[];
  summary: string;
  latestAgentBriefingId?: string | null;
}

const DAY_MS = 86_400_000;

export async function buildDiscoverBriefing(): Promise<DiscoverBriefing> {
  const [active, counts] = await Promise.all([
    getActiveCandidates(),
    getPipelineCounts(),
  ]);

  const now = Date.now();
  const newQualified: DiscoverBriefingItem[] = [];
  const approachingPivot: DiscoverBriefingItem[] = [];
  const deteriorating: DiscoverBriefingItem[] = [];
  const earningsRisk: DiscoverBriefingItem[] = [];

  for (const c of active) {
    const dist =
      c.distanceToPivotPct != null ? parseFloat(c.distanceToPivotPct) : null;
    const addedMs = new Date(c.addedAt).getTime();
    const base = {
      id: c.id,
      symbol: c.symbol,
      stage: c.stage,
      distanceToPivotPct: dist,
      earningsDays: c.earningsDays,
    };

    if (c.stage === "WATCHLIST" && now - addedMs < 2 * DAY_MS) {
      newQualified.push({
        ...base,
        note: `New Qualified — SEPA ${c.sepaPassCount ?? "?"}/8, score ${c.score}`,
      });
    }

    if (
      dist != null &&
      Math.abs(dist) <= 15 &&
      (c.stage === "WATCHLIST" || c.stage === "ON_DECK")
    ) {
      approachingPivot.push({
        ...base,
        note: `${dist.toFixed(1)}% from pivot — consider promote`,
      });
    }

    if (
      (c.sepaPassCount != null && c.sepaPassCount < 6) ||
      c.volumeSignal === "DISTRIBUTION" ||
      (c.relativeStrength != null && c.relativeStrength < 40)
    ) {
      deteriorating.push({
        ...base,
        note: [
          c.sepaPassCount != null ? `SEPA ${c.sepaPassCount}/8` : null,
          c.volumeSignal === "DISTRIBUTION" ? "distribution volume" : null,
          c.relativeStrength != null && c.relativeStrength < 40
            ? `RS ${c.relativeStrength}`
            : null,
        ]
          .filter(Boolean)
          .join(", "),
      });
    }

    if (c.earningsDays != null && c.earningsDays <= 7) {
      earningsRisk.push({
        ...base,
        note: `Earnings in ${c.earningsDays}d`,
      });
    }
  }

  approachingPivot.sort(
    (a, b) =>
      Math.abs(a.distanceToPivotPct ?? 99) - Math.abs(b.distanceToPivotPct ?? 99)
  );

  const summaryParts = [
    `${counts.WATCHLIST ?? 0} Qualified → ${counts.ON_DECK ?? 0} On Deck → ${counts.ACTIONABLE ?? 0} Actionable`,
  ];
  if (newQualified.length)
    summaryParts.push(`${newQualified.length} new in last 48h`);
  if (approachingPivot.length)
    summaryParts.push(`${approachingPivot.length} near pivot`);
  if (deteriorating.length)
    summaryParts.push(`${deteriorating.length} deteriorating`);
  if (earningsRisk.length)
    summaryParts.push(`${earningsRisk.length} earnings ≤7d`);

  let latestAgentBriefingId: string | null = null;
  try {
    const [row] = await db
      .select({ briefingId: briefings.briefingId })
      .from(briefings)
      .where(eq(briefings.type, "MORNING"))
      .orderBy(desc(briefings.generatedAt))
      .limit(1);
    latestAgentBriefingId = row?.briefingId ?? null;
  } catch {
    /* briefings table optional in some envs */
  }

  return {
    generatedAt: new Date().toISOString(),
    counts,
    newQualified: newQualified.slice(0, 12),
    approachingPivot: approachingPivot.slice(0, 12),
    deteriorating: deteriorating.slice(0, 12),
    earningsRisk: earningsRisk.slice(0, 12),
    summary: summaryParts.join(" · "),
    latestAgentBriefingId,
  };
}
