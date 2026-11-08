/**
 * Discover briefing — production attention feed (deterministic).
 *
 * Goal: answer "what should I do next on Discover?" in under 10 seconds.
 * Not a restatement of pipeline counts. Ranked actions + tight buckets.
 *
 * Refs: feature-discovery.md §2.2 Job 2 / UI morning briefing
 */

import { getActiveCandidates, getPipelineCounts } from "@/lib/services/candidate-service";
import { db } from "@/lib/db";
import { briefings } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { RS_CLIFF } from "@/lib/services/discover-invalidation";
import { getTradingPlan } from "@/lib/services/trading-plan-service";
import { setupMatchesStrategy } from "@/lib/strategy-templates";

export type BriefingAction =
  | "PROMOTE"
  | "ADVANCE"
  | "SET_ALERT"
  | "REVIEW"
  | "DEMOTE"
  | "REJECT"
  | "WATCH_EARNINGS";

export type BriefingUrgency = "NOW" | "TODAY" | "WATCH";

export interface DiscoverBriefingItem {
  id: number;
  symbol: string;
  note: string;
  stage: string;
  distanceToPivotPct?: number | null;
  earningsDays?: number | null;
  score?: number | null;
  sepaPassCount?: number | null;
  setupType?: string | null;
  action: BriefingAction;
  urgency: BriefingUrgency;
  /** Lower = higher priority */
  priority: number;
}

export interface DiscoverBriefing {
  generatedAt: string;
  counts: Record<string, number>;
  /** Ranked next moves — primary UI surface */
  topActions: DiscoverBriefingItem[];
  newQualified: DiscoverBriefingItem[];
  approachingPivot: DiscoverBriefingItem[];
  deteriorating: DiscoverBriefingItem[];
  earningsRisk: DiscoverBriefingItem[];
  summary: string;
  headline: string;
  agentSummary: string | null;
  latestAgentBriefingId: string | null;
}

const DAY_MS = 86_400_000;

/** New Qualified only if still structurally relevant (not 80% below pivot). */
export const NEW_QUALIFIED_MAX_PIVOT_PCT = 25;
/** Near-pivot attention band. */
export const NEAR_PIVOT_PCT = 10;
/** Soft forming band (shown with lower urgency). */
export const FORMING_PIVOT_PCT = 15;
/** Align with invalidation SEPA floor — don't call SEPA 6 "deteriorating". */
export const DETERIORATING_SEPA_MAX = 4;
export const DETERIORATING_RS_MAX = RS_CLIFF; // 30

export interface BriefingCandidateInput {
  id: number;
  symbol: string;
  stage: string;
  score: number;
  sepaPassCount: number | null;
  relativeStrength: number | null;
  volumeSignal: string | null;
  setupType: string | null;
  distanceToPivotPct: number | null;
  earningsDays: number | null;
  planEntry: string | null;
  alertActive: boolean | null;
  addedAt: Date | string;
}

function absDist(d: number | null | undefined): number {
  if (d == null || !Number.isFinite(d)) return Number.POSITIVE_INFINITY;
  return Math.abs(d);
}

function setupTag(setupType: string | null | undefined): string {
  if (!setupType || setupType === "NONE" || setupType === "SEPA") return "";
  return ` · ${setupType}`;
}

/** Pure classifier — exported for unit tests. */
export function classifyBriefingItems(
  candidates: BriefingCandidateInput[],
  nowMs = Date.now(),
  strategyId?: string,
): {
  newQualified: DiscoverBriefingItem[];
  approachingPivot: DiscoverBriefingItem[];
  deteriorating: DiscoverBriefingItem[];
  earningsRisk: DiscoverBriefingItem[];
} {
  const newQualified: DiscoverBriefingItem[] = [];
  const approachingPivot: DiscoverBriefingItem[] = [];
  const deteriorating: DiscoverBriefingItem[] = [];
  const earningsRisk: DiscoverBriefingItem[] = [];

  // Track primary bucket membership to avoid contradictory lists
  const primary = new Map<number, "earn" | "deter" | "pivot" | "new">();

  const matchesStrategy = (setup: string | null | undefined): boolean => {
    if (!strategyId) return true;
    if (!setup || setup === "SEPA" || setup === "NONE") return true;
    return setupMatchesStrategy(setup, strategyId);
  };

  for (const c of candidates) {
    const onStrategy = matchesStrategy(c.setupType);
    const dist = c.distanceToPivotPct;
    const ad = absDist(dist);
    const addedMs = new Date(c.addedAt).getTime();
    const ageOk = Number.isFinite(addedMs) && nowMs - addedMs < 2 * DAY_MS;

    const base = {
      id: c.id,
      symbol: c.symbol,
      stage: c.stage,
      distanceToPivotPct: dist,
      earningsDays: c.earningsDays,
      score: c.score,
      sepaPassCount: c.sepaPassCount,
      setupType: c.setupType,
    };

    // Earnings first — hard catalyst overrides soft lists
    if (c.earningsDays != null && c.earningsDays <= 7) {
      const urgency: BriefingUrgency =
        c.earningsDays <= 2 ? "NOW" : c.earningsDays <= 5 ? "TODAY" : "WATCH";
      earningsRisk.push({
        ...base,
        action: "WATCH_EARNINGS",
        urgency,
        priority: 100 + c.earningsDays,
        note:
          c.earningsDays <= 0
            ? "Earnings today / overdue — size down or stand aside"
            : `Earnings in ${c.earningsDays}d — review plan & risk before entry`,
      });
      primary.set(c.id, "earn");
    }

    // True deterioration (aligned with invalidation posture)
    const brokenSepa =
      c.sepaPassCount != null && c.sepaPassCount <= DETERIORATING_SEPA_MAX;
    const rsCliff =
      c.relativeStrength != null && c.relativeStrength < DETERIORATING_RS_MAX;
    const distributing = c.volumeSignal === "DISTRIBUTION";
    if (brokenSepa || rsCliff || distributing) {
      const reasons = [
        brokenSepa ? `SEPA ${c.sepaPassCount}/8 (structure weak)` : null,
        rsCliff ? `RS ${c.relativeStrength} (cliff)` : null,
        distributing ? "distribution volume" : null,
      ].filter(Boolean);
      const action: BriefingAction =
        brokenSepa || (rsCliff && distributing) ? "REJECT" : "DEMOTE";
      deteriorating.push({
        ...base,
        action,
        urgency: brokenSepa ? "TODAY" : "WATCH",
        priority: brokenSepa ? 200 : rsCliff ? 220 : 240,
        note: `${reasons.join(" · ")} — ${
          action === "REJECT" ? "remove from pipeline" : "demote or tighten stop"
        }`,
      });
      if (!primary.has(c.id)) primary.set(c.id, "deter");
    }

    // Near pivot — only if not already earning-blocked / broken, and on-strategy
    if (
      onStrategy &&
      !brokenSepa &&
      ad <= FORMING_PIVOT_PCT &&
      (c.stage === "WATCHLIST" ||
        c.stage === "ON_DECK" ||
        c.stage === "ACTIONABLE")
    ) {
      const near = ad <= NEAR_PIVOT_PCT;
      let action: BriefingAction = "REVIEW";
      let urgency: BriefingUrgency = near ? "TODAY" : "WATCH";
      let note = "";

      if (c.stage === "WATCHLIST" && near) {
        action = "PROMOTE";
        urgency = ad <= 5 ? "NOW" : "TODAY";
        note = `${dist!.toFixed(1)}% from pivot${setupTag(c.setupType)} — promote to On Deck`;
      } else if (c.stage === "ON_DECK" && near) {
        action = c.planEntry ? "ADVANCE" : "REVIEW";
        urgency = ad <= 5 ? "NOW" : "TODAY";
        note = c.planEntry
          ? `${dist!.toFixed(1)}% from pivot · plan set — advance to Actionable`
          : `${dist!.toFixed(1)}% from pivot — finish trade plan, then Actionable`;
      } else if (c.stage === "ACTIONABLE" && near) {
        action = c.alertActive ? "REVIEW" : "SET_ALERT";
        urgency = ad <= 3 ? "NOW" : "TODAY";
        note = c.alertActive
          ? `${dist!.toFixed(1)}% from entry — alert armed, wait for trigger`
          : `${dist!.toFixed(1)}% from entry — set price alert at plan entry`;
      } else if (ad <= FORMING_PIVOT_PCT && c.stage === "WATCHLIST") {
        action = "REVIEW";
        urgency = "WATCH";
        note = `${dist!.toFixed(1)}% from pivot — setup forming, watch for ≤10%`;
      } else {
        continue;
      }

      approachingPivot.push({
        ...base,
        action,
        urgency,
        priority: Math.round(ad * 10) + (urgency === "NOW" ? 0 : urgency === "TODAY" ? 50 : 100),
        note,
      });
      if (!primary.has(c.id) || primary.get(c.id) === "new") {
        primary.set(c.id, "pivot");
      }
    }

    // New Qualified — fresh, on-strategy, not already in pivot, not far-below-pivot
    if (onStrategy && !primary.has(c.id) && c.stage === "WATCHLIST" && ageOk && ad <= NEW_QUALIFIED_MAX_PIVOT_PCT) {
      newQualified.push({
        ...base,
        action: ad <= NEAR_PIVOT_PCT ? "PROMOTE" : "REVIEW",
        urgency: ad <= NEAR_PIVOT_PCT ? "TODAY" : "WATCH",
        priority: 300 + Math.round(ad),
        note: `Added ${Math.max(0, Math.floor((nowMs - addedMs) / DAY_MS))}d ago · SEPA ${c.sepaPassCount ?? "?"}/8 · score ${c.score}${setupTag(c.setupType)}${
          Number.isFinite(ad) ? ` · ${dist!.toFixed(1)}% to pivot` : ""
        }`,
      });
      if (!primary.has(c.id)) primary.set(c.id, "new");
    }
  }

  // Dedupe: if name is deteriorating (REJECT) or earnings NOW, drop from pivot/new
  const rejectIds = new Set(
    deteriorating.filter((d) => d.action === "REJECT").map((d) => d.id)
  );
  const earnNowIds = new Set(
    earningsRisk.filter((e) => e.urgency === "NOW").map((e) => e.id)
  );

  const filterOut = (items: DiscoverBriefingItem[]) =>
    items.filter((i) => !rejectIds.has(i.id) && !earnNowIds.has(i.id));

  approachingPivot.sort((a, b) => a.priority - b.priority);
  newQualified.sort((a, b) => a.priority - b.priority);
  deteriorating.sort((a, b) => a.priority - b.priority);
  earningsRisk.sort((a, b) => a.priority - b.priority);

  // If in both pivot and deteriorating (soft), keep both but prefer pivot for topActions
  // Soft deteriorate (DEMOTE) can stay alongside pivot — trader should see tension

  return {
    newQualified: filterOut(newQualified).slice(0, 8),
    approachingPivot: filterOut(approachingPivot).slice(0, 8),
    deteriorating: deteriorating.slice(0, 8),
    earningsRisk: earningsRisk.slice(0, 8),
  };
}

export function buildTopActions(parts: {
  earningsRisk: DiscoverBriefingItem[];
  approachingPivot: DiscoverBriefingItem[];
  deteriorating: DiscoverBriefingItem[];
  newQualified: DiscoverBriefingItem[];
}): DiscoverBriefingItem[] {
  const seen = new Set<number>();
  const out: DiscoverBriefingItem[] = [];

  const push = (items: DiscoverBriefingItem[]) => {
    for (const i of items) {
      if (seen.has(i.id)) continue;
      // Only actionable urgencies for top strip
      if (i.urgency === "WATCH" && i.action === "REVIEW") continue;
      seen.add(i.id);
      out.push(i);
      if (out.length >= 5) return;
    }
  };

  // Order: earnings NOW → near-pivot NOW/TODAY → reject/demote → new promotes
  push(parts.earningsRisk.filter((e) => e.urgency === "NOW" || e.urgency === "TODAY"));
  push(
    parts.approachingPivot.filter(
      (p) =>
        p.action === "PROMOTE" ||
        p.action === "ADVANCE" ||
        p.action === "SET_ALERT"
    )
  );
  push(parts.deteriorating.filter((d) => d.action === "REJECT" || d.action === "DEMOTE"));
  push(parts.newQualified.filter((n) => n.action === "PROMOTE"));

  return out.slice(0, 5);
}

export function buildBriefingCopy(parts: {
  topActions: DiscoverBriefingItem[];
  counts: Record<string, number>;
  approachingPivot: DiscoverBriefingItem[];
  deteriorating: DiscoverBriefingItem[];
  earningsRisk: DiscoverBriefingItem[];
  newQualified: DiscoverBriefingItem[];
}): { headline: string; summary: string } {
  const { topActions, counts, approachingPivot, deteriorating, earningsRisk, newQualified } =
    parts;

  if (topActions.length === 0) {
    return {
      headline: "Pipeline quiet — no urgent moves",
      summary: `${counts.WATCHLIST ?? 0} Qualified · ${counts.ON_DECK ?? 0} On Deck · ${counts.ACTIONABLE ?? 0} Actionable. Nothing within action distance right now.`,
    };
  }

  const first = topActions[0];
  const verb =
    first.action === "PROMOTE"
      ? `Promote ${first.symbol}`
      : first.action === "ADVANCE"
        ? `Advance ${first.symbol} to Actionable`
        : first.action === "SET_ALERT"
          ? `Arm alert on ${first.symbol}`
          : first.action === "REJECT"
            ? `Remove ${first.symbol}`
            : first.action === "DEMOTE"
              ? `Demote ${first.symbol}`
              : first.action === "WATCH_EARNINGS"
                ? `Earnings risk: ${first.symbol}`
                : `Review ${first.symbol}`;

  const extras = topActions
    .slice(1, 3)
    .map((a) => a.symbol)
    .join(", ");

  const headline = extras ? `${verb} · also ${extras}` : verb;

  const bits: string[] = [];
  const nowPivot = approachingPivot.filter((p) => p.urgency === "NOW").length;
  if (nowPivot) bits.push(`${nowPivot} at pivot`);
  if (earningsRisk.length) bits.push(`${earningsRisk.length} earnings ≤7d`);
  if (deteriorating.some((d) => d.action === "REJECT"))
    bits.push(`${deteriorating.filter((d) => d.action === "REJECT").length} broken structure`);
  if (newQualified.length) bits.push(`${newQualified.length} fresh Qualified`);

  const summary =
    bits.length > 0
      ? `${bits.join(" · ")}. Next: ${first.note}`
      : first.note;

  return { headline, summary };
}

export async function buildDiscoverBriefing(): Promise<DiscoverBriefing> {
  const [active, counts, plan] = await Promise.all([
    getActiveCandidates(),
    getPipelineCounts(),
    getTradingPlan().catch(() => null),
  ]);
  const strategyId = plan?.strategy;

  const inputs: BriefingCandidateInput[] = active.map((c) => ({
    id: c.id,
    symbol: c.symbol,
    stage: c.stage,
    score: c.score,
    sepaPassCount: c.sepaPassCount,
    relativeStrength: c.relativeStrength,
    volumeSignal: c.volumeSignal,
    setupType: c.setupType,
    distanceToPivotPct:
      c.distanceToPivotPct != null ? parseFloat(c.distanceToPivotPct) : null,
    earningsDays: c.earningsDays,
    planEntry: c.planEntry,
    alertActive: c.alertActive,
    addedAt: c.addedAt,
  }));

  const buckets = classifyBriefingItems(inputs, Date.now(), strategyId ?? undefined);
  const topActions = buildTopActions(buckets);
  const { headline, summary } = buildBriefingCopy({
    topActions,
    counts,
    ...buckets,
  });

  let latestAgentBriefingId: string | null = null;
  let agentSummary: string | null = null;
  try {
    const [row] = await db
      .select({
        briefingId: briefings.briefingId,
        summary: briefings.summary,
        generatedAt: briefings.generatedAt,
      })
      .from(briefings)
      .where(eq(briefings.type, "MORNING"))
      .orderBy(desc(briefings.generatedAt))
      .limit(1);
    if (row) {
      // Only surface if from the last 36h
      const age = Date.now() - new Date(row.generatedAt).getTime();
      if (age < 36 * DAY_MS && row.summary?.trim()) {
        latestAgentBriefingId = row.briefingId;
        agentSummary = row.summary.trim();
      }
    }
  } catch {
    /* briefings optional */
  }

  return {
    generatedAt: new Date().toISOString(),
    counts,
    topActions,
    newQualified: buckets.newQualified,
    approachingPivot: buckets.approachingPivot,
    deteriorating: buckets.deteriorating,
    earningsRisk: buckets.earningsRisk,
    summary,
    headline,
    agentSummary,
    latestAgentBriefingId,
  };
}
