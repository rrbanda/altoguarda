/**
 * Briefing Service — CRUD for agent-generated briefings
 *
 * Briefings are produced by Hermes cron jobs (morning, EOD, weekly,
 * monthly, quarterly) and stored in PostgreSQL for durable, queryable
 * access. The agent POSTs structured JSON; the UI reads by type + date.
 */

import { db } from "@/lib/db";
import { briefings } from "@/db/schema";
import { eq, and, gte, lte, desc } from "drizzle-orm";

export type BriefingType =
  | "MORNING"
  | "EOD"
  | "WEEKLY"
  | "MONTHLY"
  | "QUARTERLY";

export interface BriefingSection {
  title: string;
  content: string;
  status?: "OK" | "WARNING" | "CRITICAL";
}

export interface CreateBriefingInput {
  type: BriefingType;
  targetDate: string; // YYYY-MM-DD
  hermesSessionId?: string;
  regime?: string;
  summary?: string;
  sections: BriefingSection[];
  actionItems?: string[];
  metadata?: Record<string, unknown>;
}

export interface BriefingRow {
  briefingId: string;
  type: string;
  targetDate: string;
  generatedAt: string;
  hermesSessionId: string | null;
  regime: string | null;
  summary: string | null;
  sections: BriefingSection[];
  actionItems: string[] | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

const VALID_TYPES: BriefingType[] = [
  "MORNING",
  "EOD",
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
];

export function isValidBriefingType(t: string): t is BriefingType {
  return VALID_TYPES.includes(t as BriefingType);
}

/** Create or replace a briefing for a given type + date. */
export async function createBriefing(
  input: CreateBriefingInput
): Promise<BriefingRow> {
  const existing = await db
    .select({ briefingId: briefings.briefingId })
    .from(briefings)
    .where(
      and(
        eq(briefings.type, input.type),
        eq(briefings.targetDate, input.targetDate)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    // Replace existing briefing for this type+date
    const [updated] = await db
      .update(briefings)
      .set({
        hermesSessionId: input.hermesSessionId ?? null,
        regime: input.regime ?? null,
        summary: input.summary ?? null,
        sections: input.sections,
        actionItems: input.actionItems ?? null,
        metadata: input.metadata ?? null,
        generatedAt: new Date(),
      })
      .where(eq(briefings.briefingId, existing[0].briefingId))
      .returning();

    return mapRow(updated);
  }

  const [row] = await db
    .insert(briefings)
    .values({
      type: input.type,
      targetDate: input.targetDate,
      hermesSessionId: input.hermesSessionId ?? null,
      regime: input.regime ?? null,
      summary: input.summary ?? null,
      sections: input.sections,
      actionItems: input.actionItems ?? null,
      metadata: input.metadata ?? null,
    })
    .returning();

  return mapRow(row);
}

/** Get a single briefing by ID. */
export async function getBriefingById(
  briefingId: string
): Promise<BriefingRow | null> {
  const [row] = await db
    .select()
    .from(briefings)
    .where(eq(briefings.briefingId, briefingId))
    .limit(1);

  return row ? mapRow(row) : null;
}

/** Get the latest briefing for a given type. */
export async function getLatestBriefing(
  type: BriefingType
): Promise<BriefingRow | null> {
  const [row] = await db
    .select()
    .from(briefings)
    .where(eq(briefings.type, type))
    .orderBy(desc(briefings.targetDate))
    .limit(1);

  return row ? mapRow(row) : null;
}

/** List briefings by type within a date range. */
export async function listBriefings(opts: {
  type?: BriefingType;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  limit?: number;
}): Promise<BriefingRow[]> {
  const conditions = [];

  if (opts.type) {
    conditions.push(eq(briefings.type, opts.type));
  }
  if (opts.from) {
    conditions.push(gte(briefings.targetDate, opts.from));
  }
  if (opts.to) {
    conditions.push(lte(briefings.targetDate, opts.to));
  }

  const rows = await db
    .select()
    .from(briefings)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(briefings.targetDate))
    .limit(opts.limit ?? 60);

  return rows.map(mapRow);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRow(row: any): BriefingRow {
  return {
    briefingId: row.briefingId,
    type: row.type,
    targetDate: row.targetDate,
    generatedAt:
      row.generatedAt instanceof Date
        ? row.generatedAt.toISOString()
        : String(row.generatedAt),
    hermesSessionId: row.hermesSessionId,
    regime: row.regime,
    summary: row.summary,
    sections: (row.sections ?? []) as BriefingSection[],
    actionItems: (row.actionItems ?? null) as string[] | null,
    metadata: (row.metadata ?? null) as Record<string, unknown> | null,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
  };
}
