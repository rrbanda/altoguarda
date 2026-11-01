import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getMostActiveStocks) {
      return NextResponse.json(
        { error: "Most active stocks not supported by this broker" },
        { status: 501 }
      );
    }

    const { searchParams } = new URL(req.url);
    const by = (searchParams.get("by") ?? "volume") as "volume" | "trades";
    const top = parseInt(searchParams.get("top") ?? "20", 10);

    const active = await broker.getMostActiveStocks(by, top);
    return NextResponse.json({ most_actives: active, count: active.length });
  } catch (err) {
    console.error("Most active stocks error:", err);
    return NextResponse.json(
      { error: "Failed to fetch most active stocks", detail: String(err) },
      { status: 502 }
    );
  }
}
