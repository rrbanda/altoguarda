import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

/**
 * POST /api/portfolio/positions/close
 * Body: { symbol: string, qty?: number, percentage?: number }
 *
 * Close a single position or close all positions.
 * If symbol is "*", closes all positions.
 */
export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    const body = await req.json();

    if (body.symbol === "*") {
      if (!broker.closeAllPositions) {
        return NextResponse.json(
          { error: "Close all positions not supported by this broker" },
          { status: 501 }
        );
      }
      const results = await broker.closeAllPositions(true);
      return NextResponse.json({
        action: "close_all",
        results,
        count: results.length,
      });
    }

    if (!body.symbol || typeof body.symbol !== "string") {
      return NextResponse.json(
        { error: "symbol is required" },
        { status: 400 }
      );
    }

    if (!broker.closePosition) {
      return NextResponse.json(
        { error: "Close position not supported by this broker" },
        { status: 501 }
      );
    }

    const result = await broker.closePosition(
      body.symbol,
      body.qty ?? undefined,
      body.percentage ?? undefined
    );

    return NextResponse.json({
      action: "close",
      symbol: body.symbol,
      ...result,
    });
  } catch (err) {
    console.error("Close position error:", err);
    return NextResponse.json(
      { error: "Failed to close position", detail: String(err) },
      { status: 502 }
    );
  }
}
