import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getMarketMovers) {
      return NextResponse.json(
        { error: "Market movers not supported by this broker" },
        { status: 501 }
      );
    }

    const { searchParams } = new URL(req.url);
    const marketType = searchParams.get("market_type") ?? "stocks";

    const movers = await broker.getMarketMovers(marketType);
    return NextResponse.json(movers);
  } catch (err) {
    console.error("Market movers error:", err);
    return NextResponse.json(
      { error: "Failed to fetch market movers", detail: String(err) },
      { status: 502 }
    );
  }
}
