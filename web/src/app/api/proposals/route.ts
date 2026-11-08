/**
 * GET  /api/proposals?status=...&limit=50
 * POST /api/proposals — create a new proposal manually
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { createProposal, listProposals } from "@/lib/services/proposal-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const status = req.nextUrl.searchParams.get("status") ?? undefined;
  const limit = parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10);

  try {
    const result = await listProposals({ status, limit });
    return NextResponse.json({ proposals: result });
  } catch (err) {
    console.error("[proposals] List error:", err);
    return NextResponse.json(
      { error: "Failed to list proposals" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();

    // Validate required fields
    const required = ["symbol", "side", "setupType", "entryPrice", "stopPrice", "targetPrice", "quantity"];
    for (const field of required) {
      if (body[field] == null) {
        return NextResponse.json(
          { error: `Missing required field: ${field}` },
          { status: 400 }
        );
      }
    }

    // Validate side
    if (!["BUY", "SELL"].includes(body.side)) {
      return NextResponse.json(
        { error: "side must be BUY or SELL" },
        { status: 400 }
      );
    }

    // Validate prices are absolute (not percentages) — TradingAgents schema pattern
    const priceFields = ["entryPrice", "stopPrice", "targetPrice"];
    for (const field of priceFields) {
      const val = body[field];
      if (typeof val === "string") {
        if (val.includes("%")) {
          return NextResponse.json(
            { error: `${field} must be an absolute price, not a percentage` },
            { status: 400 }
          );
        }
        if (val.startsWith("$")) {
          body[field] = val.replace(/[$,]/g, "");
        }
      }
      const num = parseFloat(body[field]);
      if (isNaN(num) || num <= 0) {
        return NextResponse.json(
          { error: `${field} must be a positive number` },
          { status: 400 }
        );
      }
    }

    // Validate conviction rating if provided
    const validRatings = ["STRONG_BUY", "BUY", "HOLD", "SELL", "STRONG_SELL"];
    if (body.convictionRating && !validRatings.includes(body.convictionRating)) {
      return NextResponse.json(
        { error: `convictionRating must be one of: ${validRatings.join(", ")}` },
        { status: 400 }
      );
    }

    // Validate prices make sense for BUY
    if (body.side === "BUY") {
      if (parseFloat(body.stopPrice) >= parseFloat(body.entryPrice)) {
        return NextResponse.json(
          { error: "Stop price must be below entry price for BUY" },
          { status: 400 }
        );
      }
      if (parseFloat(body.targetPrice) <= parseFloat(body.entryPrice)) {
        return NextResponse.json(
          { error: "Target price must be above entry price for BUY" },
          { status: 400 }
        );
      }
    }

    const result = await createProposal({
      symbol: body.symbol.toUpperCase(),
      companyName: body.companyName,
      side: body.side,
      setupType: body.setupType,
      entryPrice: parseFloat(body.entryPrice),
      stopPrice: parseFloat(body.stopPrice),
      targetPrice: parseFloat(body.targetPrice),
      quantity: parseInt(body.quantity, 10),
      rationale: body.rationale,
      catalyst: body.catalyst,
      // Multi-perspective analysis fields
      bullCase: body.bullCase,
      bearCase: body.bearCase,
      debateSummary: body.debateSummary,
      riskAssessment: body.riskAssessment,
      analystReports: body.analystReports,
      confidence: body.confidence,
      timeHorizon: body.timeHorizon,
      // 5-tier conviction + context (TradingAgents v2)
      convictionRating: body.convictionRating,
      instrumentIdentity: body.instrumentIdentity,
      portfolioContextAtPlan: body.portfolioContextAtPlan,
      pastLessonsUsed: body.pastLessonsUsed,
      analysisMetadata: body.analysisMetadata,
    });

    return NextResponse.json(result, {
      status: result.riskGateDecision === "ALLOW" ? 201 : 200,
    });
  } catch (err) {
    console.error("[proposals] Create error:", err);
    return NextResponse.json(
      { error: "Failed to create proposal" },
      { status: 500 }
    );
  }
}
