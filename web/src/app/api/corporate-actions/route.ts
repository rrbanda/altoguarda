import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getCorporateActions) {
      return NextResponse.json(
        { error: "Corporate actions not supported by this broker" },
        { status: 501 }
      );
    }

    const { searchParams } = new URL(req.url);
    const symbolsRaw = searchParams.get("symbols");
    if (!symbolsRaw) {
      return NextResponse.json(
        { error: "symbols query parameter required (comma-separated)" },
        { status: 400 }
      );
    }
    const symbols = symbolsRaw.split(",").map((s) => s.trim().toUpperCase());
    const types = searchParams.get("types")?.split(",") ?? undefined;
    const start = searchParams.get("start") ?? undefined;
    const end = searchParams.get("end") ?? undefined;

    const actions = await broker.getCorporateActions(symbols, types, start, end);
    return NextResponse.json({ corporate_actions: actions, count: actions.length });
  } catch (err) {
    console.error("Corporate actions error:", err);
    return NextResponse.json(
      { error: "Failed to fetch corporate actions", detail: String(err) },
      { status: 502 }
    );
  }
}
