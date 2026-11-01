import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    const brokerPositions = await broker.getPositions();

    const positions = brokerPositions.map((p) => ({
      symbol: p.symbol,
      companyName: p.symbol, // enriched later from DB
      quantity: p.quantity,
      avgEntryPrice: p.avgEntryPrice,
      currentPrice: p.currentPrice,
      marketValue: p.marketValue,
      unrealizedPnl: p.unrealizedPnl,
      unrealizedPnlPct: p.unrealizedPnlPct,
      realizedPnl: p.realizedPnl,
    }));

    return NextResponse.json({
      positions,
      count: positions.length,
      lastUpdated: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Portfolio positions error:", err);
    return NextResponse.json(
      { error: "Failed to fetch positions", detail: String(err) },
      { status: 502 }
    );
  }
}
