/**
 * GET   /api/journal/:id — single entry
 * PATCH /api/journal/:id — update entry
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getJournalEntry,
  updateJournalEntry,
} from "@/lib/services/journal-service";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const entryId = parseInt(id, 10);

  if (isNaN(entryId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  try {
    const entry = await getJournalEntry(entryId);
    if (!entry) {
      return NextResponse.json(
        { error: "Journal entry not found" },
        { status: 404 }
      );
    }
    return NextResponse.json(entry);
  } catch (err) {
    console.error(`[journal] Get error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to fetch journal entry" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const entryId = parseInt(id, 10);

  if (isNaN(entryId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const entry = await updateJournalEntry(entryId, {
      exitAnalysis: body.exitAnalysis,
      lessons: body.lessons,
      ruleAdherence: body.ruleAdherence,
      tags: body.tags,
      wouldTakeAgain: body.wouldTakeAgain,
    });

    return NextResponse.json(entry);
  } catch (err) {
    console.error(`[journal] Update error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to update journal entry" },
      { status: 500 }
    );
  }
}
