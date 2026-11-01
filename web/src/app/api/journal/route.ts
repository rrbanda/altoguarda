/**
 * GET  /api/journal — list entries
 * POST /api/journal — create entry
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  listJournalEntries,
  createJournalEntry,
} from "@/lib/services/journal-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const limit = parseInt(
    req.nextUrl.searchParams.get("limit") ?? "50",
    10
  );

  try {
    const entries = await listJournalEntries(limit);
    return NextResponse.json({ entries });
  } catch (err) {
    console.error("[journal] List error:", err);
    return NextResponse.json(
      { error: "Failed to list journal entries" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();

    if (!body.symbol || !body.setupType) {
      return NextResponse.json(
        { error: "Missing required fields: symbol, setupType" },
        { status: 400 }
      );
    }

    const entry = await createJournalEntry({
      positionId: body.positionId,
      symbol: body.symbol,
      setupType: body.setupType,
      entryDate: body.entryDate,
      exitDate: body.exitDate,
      entryPrice: body.entryPrice ? parseFloat(body.entryPrice) : undefined,
      exitPrice: body.exitPrice ? parseFloat(body.exitPrice) : undefined,
      rMultiple: body.rMultiple ? parseFloat(body.rMultiple) : undefined,
      entryRationale: body.entryRationale,
      exitAnalysis: body.exitAnalysis,
      lessons: body.lessons,
      ruleAdherence: body.ruleAdherence,
      tags: body.tags,
      wouldTakeAgain: body.wouldTakeAgain,
    });

    return NextResponse.json(entry, { status: 201 });
  } catch (err) {
    console.error("[journal] Create error:", err);
    return NextResponse.json(
      { error: "Failed to create journal entry" },
      { status: 500 }
    );
  }
}
