/**
 * GET /api/reflections/context?symbol=AAPL
 *
 * Returns formatted past lessons for agent prompt injection.
 * Same-ticker (5 most recent) + cross-ticker (3 most recent).
 * Mirrors TradingAgents' get_past_context() → PM prompt injection.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getPastContext, formatPastContextForPrompt } from "@/lib/services/settlement-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbol = req.nextUrl.searchParams.get("symbol");
  if (!symbol) {
    return NextResponse.json(
      { error: "symbol query parameter is required" },
      { status: 400 }
    );
  }

  const nSame = parseInt(req.nextUrl.searchParams.get("n_same") ?? "5", 10);
  const nCross = parseInt(req.nextUrl.searchParams.get("n_cross") ?? "3", 10);

  try {
    const context = await getPastContext(symbol, { nSame, nCross });
    const formatted = formatPastContextForPrompt(context);

    return NextResponse.json({
      symbol: symbol.toUpperCase(),
      sameTickerCount: context.sameTickerLessons.length,
      crossTickerCount: context.crossTickerLessons.length,
      sameTickerLessons: context.sameTickerLessons,
      crossTickerLessons: context.crossTickerLessons,
      formattedPrompt: formatted,
    });
  } catch (err) {
    console.error("[reflections/context] error:", err);
    return NextResponse.json(
      { error: "Failed to fetch past context" },
      { status: 500 }
    );
  }
}
