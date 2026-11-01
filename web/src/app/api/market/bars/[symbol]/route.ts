import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import type { HistoricalBarsParams } from "@/lib/broker/types";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getHistoricalBars) {
      return NextResponse.json(
        { error: "Historical bars not supported by this broker" },
        { status: 501 }
      );
    }

    const { symbol } = await params;
    const { searchParams } = new URL(req.url);
    const barsParams: HistoricalBarsParams = {
      timeframe: searchParams.get("timeframe") ?? "1D",
    };
    if (searchParams.has("start")) barsParams.start = searchParams.get("start")!;
    if (searchParams.has("end")) barsParams.end = searchParams.get("end")!;
    if (searchParams.has("limit")) barsParams.limit = parseInt(searchParams.get("limit")!, 10);
    if (searchParams.has("feed")) barsParams.feed = searchParams.get("feed") as "iex" | "sip";
    if (searchParams.has("sort")) barsParams.sort = searchParams.get("sort") as "asc" | "desc";

    const bars = await broker.getHistoricalBars(symbol, barsParams);
    return NextResponse.json({ symbol: symbol.toUpperCase(), bars, count: bars.length });
  } catch (err) {
    console.error("Historical bars error:", err);
    return NextResponse.json(
      { error: "Failed to fetch historical bars", detail: String(err) },
      { status: 502 }
    );
  }
}
