/**
 * GET  /api/reflections?symbol=...&status=...&limit=20
 * POST /api/reflections — agent records a trade reflection after position closes
 *
 * Implements the TradingAgents memory + reflection pattern:
 * Each closed trade → realized P&L → LLM reflection → lesson stored
 * Future analyses read past lessons for the same/similar tickers.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { db } from "@/lib/db";
import { tradeReflections, proposals } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { appendCandidateLesson } from "@/lib/services/candidate-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbol = req.nextUrl.searchParams.get("symbol");
  const status = req.nextUrl.searchParams.get("status");
  const limit = parseInt(req.nextUrl.searchParams.get("limit") ?? "20", 10);

  try {
    const conditions = [];
    if (symbol) conditions.push(eq(tradeReflections.symbol, symbol.toUpperCase()));
    if (status) conditions.push(eq(tradeReflections.status, status.toUpperCase()));

    const results = await db
      .select()
      .from(tradeReflections)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(tradeReflections.createdAt))
      .limit(limit);

    return NextResponse.json({ reflections: results });
  } catch (err) {
    console.error("[reflections] GET error:", err);
    return NextResponse.json({ error: "Failed to fetch reflections" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const { symbol, tradeDate, setupType, entryPrice, exitPrice, holdingDays,
            rawReturn, alphaReturn, rMultiple, reflection, originalThesis,
            thesisOutcome, lesson, positionId, proposalId } = body;

    if (!symbol || !tradeDate) {
      return NextResponse.json(
        { error: "symbol and tradeDate are required" },
        { status: 400 }
      );
    }

    const [result] = await db
      .insert(tradeReflections)
      .values({
        symbol: symbol.toUpperCase(),
        tradeDate,
        setupType,
        entryPrice: entryPrice?.toFixed?.(4) ?? entryPrice,
        exitPrice: exitPrice?.toFixed?.(4) ?? exitPrice,
        holdingDays,
        rawReturn: rawReturn?.toFixed?.(4) ?? rawReturn,
        alphaReturn: alphaReturn?.toFixed?.(4) ?? alphaReturn,
        rMultiple: rMultiple?.toFixed?.(4) ?? rMultiple,
        reflection,
        originalThesis,
        thesisOutcome,
        lesson,
        positionId,
        proposalId,
        status: reflection ? "SETTLED" : "PENDING",
        settledAt: reflection ? new Date() : null,
      })
      .returning();

    // Phase E4 — feed lesson back onto Discover candidate when proposal is linked
    const lessonText =
      (typeof lesson === "string" && lesson) ||
      (typeof reflection === "string" && reflection) ||
      "";
    if (lessonText && proposalId) {
      try {
        const [prop] = await db
          .select({ discoverCandidateId: proposals.discoverCandidateId })
          .from(proposals)
          .where(eq(proposals.proposalId, proposalId))
          .limit(1);
        if (prop?.discoverCandidateId) {
          await appendCandidateLesson(prop.discoverCandidateId, lessonText);
        }
      } catch (linkErr) {
        console.warn("[reflections] Discover lesson append failed:", linkErr);
      }
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("[reflections] POST error:", err);
    return NextResponse.json({ error: "Failed to create reflection" }, { status: 500 });
  }
}
