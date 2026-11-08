import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import { cachedCall } from "@/lib/broker/broker-cache";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    const brokerPositions = await cachedCall(
      "broker:positions",
      () => broker.getPositions(),
    );

    const positions = brokerPositions.map((p) => ({
      symbol: p.symbol,
      companyName: p.symbol,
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
      { error: "Failed to fetch positions" },
      { status: 502 }
    );
  }
}
