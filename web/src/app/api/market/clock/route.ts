import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getMarketClock) {
      return NextResponse.json(
        { error: "Market clock not supported by this broker" },
        { status: 501 }
      );
    }

    const clock = await broker.getMarketClock();
    return NextResponse.json(clock);
  } catch (err) {
    console.error("Market clock error:", err);
    return NextResponse.json(
      { error: "Failed to fetch market clock", detail: String(err) },
      { status: 502 }
    );
  }
}
