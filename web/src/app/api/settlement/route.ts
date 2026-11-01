/**
 * POST /api/settlement/run — trigger settlement for all closed positions
 * GET  /api/settlement/pending — list unsettled reflections
 * POST /api/settlement/settle — settle a specific reflection with LLM content
 *
 * Implements the TradingAgents settlement pipeline:
 * 1. Find closed positions without settled reflections
 * 2. Create PENDING reflections with computed metrics
 * 3. Agent fills in reflection + lesson → SETTLED
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  findUnsettledClosedPositions,
  createPendingReflection,
  settleReflection,
} from "@/lib/services/settlement-service";
import { db } from "@/lib/db";
import { proposals, tradeReflections } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const pending = await db
      .select()
      .from(tradeReflections)
      .where(eq(tradeReflections.status, "PENDING"))
      .orderBy(desc(tradeReflections.createdAt))
      .limit(50);

    return NextResponse.json({ pending });
  } catch (err) {
    console.error("[settlement] GET error:", err);
    return NextResponse.json(
      { error: "Failed to fetch pending settlements" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();

    // If body has reflectionId → settle a specific reflection
    if (body.reflectionId) {
      if (!body.reflection || !body.thesisOutcome || !body.lesson) {
        return NextResponse.json(
          { error: "reflection, thesisOutcome, and lesson are required" },
          { status: 400 }
        );
      }

      const result = await settleReflection(body.reflectionId, {
        reflection: body.reflection,
        thesisOutcome: body.thesisOutcome,
        lesson: body.lesson,
      });

      return NextResponse.json({ settled: result });
    }

    // Otherwise → run settlement scan for all unsettled positions
    const unsettled = await findUnsettledClosedPositions();

    if (unsettled.length === 0) {
      return NextResponse.json({
        message: "No unsettled closed positions found",
        created: 0,
      });
    }

    const created = [];
    for (const position of unsettled) {
      // Look up the original proposal for conviction rating
      let convictionAtEntry: string | undefined;
      if (position.proposalId) {
        const [proposal] = await db
          .select({ convictionRating: proposals.convictionRating })
          .from(proposals)
          .where(eq(proposals.proposalId, position.proposalId))
          .limit(1);
        convictionAtEntry = proposal?.convictionRating ?? undefined;
      }

      const reflection = await createPendingReflection({
        positionId: Number(position.id),
        symbol: position.symbol,
        setupType: position.setupType,
        entryPrice: parseFloat(position.avgEntryPrice),
        exitPrice: position.exitPrice ? parseFloat(position.exitPrice) : parseFloat(position.avgEntryPrice),
        stopPrice: parseFloat(position.currentStop),
        entryDate: position.entryDate,
        exitDate: position.exitDate ?? new Date().toISOString().split("T")[0],
        exitReason: position.exitReason ?? "UNKNOWN",
        proposalId: position.proposalId ?? undefined,
        convictionAtEntry,
      });
      created.push(reflection);
    }

    return NextResponse.json({
      message: `Created ${created.length} pending reflections`,
      created: created.length,
      reflections: created,
    });
  } catch (err) {
    console.error("[settlement] POST error:", err);
    return NextResponse.json(
      { error: "Failed to run settlement" },
      { status: 500 }
    );
  }
}
