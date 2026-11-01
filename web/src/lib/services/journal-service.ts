/**
 * Journal Service — CRUD for trade journal entries
 */

import { db } from "@/lib/db";
import { journalEntries } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

/** Create a journal entry */
export async function createJournalEntry(params: {
  positionId?: number;
  symbol: string;
  setupType: string;
  entryDate?: string;
  exitDate?: string;
  entryPrice?: number;
  exitPrice?: number;
  rMultiple?: number;
  entryRationale?: string;
  exitAnalysis?: string;
  lessons?: string;
  ruleAdherence?: Record<string, boolean>;
  tags?: string[];
  wouldTakeAgain?: "YES" | "NO" | "MAYBE";
}) {
  const [entry] = await db
    .insert(journalEntries)
    .values({
      positionId: params.positionId,
      symbol: params.symbol.toUpperCase(),
      setupType: params.setupType,
      entryDate: params.entryDate,
      exitDate: params.exitDate,
      entryPrice: params.entryPrice?.toFixed(4),
      exitPrice: params.exitPrice?.toFixed(4),
      rMultiple: params.rMultiple?.toFixed(4),
      entryRationale: params.entryRationale,
      exitAnalysis: params.exitAnalysis,
      lessons: params.lessons,
      ruleAdherence: params.ruleAdherence,
      tags: params.tags,
      wouldTakeAgain: params.wouldTakeAgain,
    })
    .returning();

  return entry;
}

/** Update a journal entry */
export async function updateJournalEntry(
  id: number,
  updates: Partial<{
    exitAnalysis: string;
    lessons: string;
    ruleAdherence: Record<string, boolean>;
    tags: string[];
    wouldTakeAgain: "YES" | "NO" | "MAYBE";
  }>
) {
  const payload: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.exitAnalysis !== undefined) payload.exitAnalysis = updates.exitAnalysis;
  if (updates.lessons !== undefined) payload.lessons = updates.lessons;
  if (updates.ruleAdherence !== undefined) payload.ruleAdherence = updates.ruleAdherence;
  if (updates.tags !== undefined) payload.tags = updates.tags;
  if (updates.wouldTakeAgain !== undefined) payload.wouldTakeAgain = updates.wouldTakeAgain;

  const [entry] = await db
    .update(journalEntries)
    .set(payload)
    .where(eq(journalEntries.id, id))
    .returning();

  return entry;
}

/** List journal entries */
export async function listJournalEntries(limit = 50) {
  return db
    .select()
    .from(journalEntries)
    .orderBy(desc(journalEntries.createdAt))
    .limit(limit);
}

/** Get a single journal entry */
export async function getJournalEntry(id: number) {
  const [entry] = await db
    .select()
    .from(journalEntries)
    .where(eq(journalEntries.id, id))
    .limit(1);
  return entry ?? null;
}
