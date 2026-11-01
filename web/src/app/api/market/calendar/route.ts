import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getMarketCalendar) {
      return NextResponse.json(
        { error: "Market calendar not supported by this broker" },
        { status: 501 }
      );
    }

    const { searchParams } = new URL(req.url);
    const start = searchParams.get("start") ?? undefined;
    const end = searchParams.get("end") ?? undefined;

    const calendar = await broker.getMarketCalendar(start, end);
    return NextResponse.json({ calendar, count: calendar.length });
  } catch (err) {
    console.error("Market calendar error:", err);
    return NextResponse.json(
      { error: "Failed to fetch market calendar", detail: String(err) },
      { status: 502 }
    );
  }
}
