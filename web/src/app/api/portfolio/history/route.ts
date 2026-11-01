import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import type { PortfolioHistoryParams } from "@/lib/broker/types";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getPortfolioHistory) {
      return NextResponse.json(
        { error: "Portfolio history not supported by this broker" },
        { status: 501 }
      );
    }

    const { searchParams } = new URL(req.url);
    const params: PortfolioHistoryParams = {};
    if (searchParams.has("period")) params.period = searchParams.get("period")!;
    if (searchParams.has("timeframe")) params.timeframe = searchParams.get("timeframe")!;
    if (searchParams.has("intraday_reporting"))
      params.intraday_reporting = searchParams.get("intraday_reporting") as PortfolioHistoryParams["intraday_reporting"];
    if (searchParams.has("pnl_reset"))
      params.pnl_reset = searchParams.get("pnl_reset") as PortfolioHistoryParams["pnl_reset"];
    if (searchParams.has("start")) params.start = searchParams.get("start")!;
    if (searchParams.has("end")) params.end = searchParams.get("end")!;

    const history = await broker.getPortfolioHistory(params);
    return NextResponse.json(history);
  } catch (err) {
    console.error("Portfolio history error:", err);
    return NextResponse.json(
      { error: "Failed to fetch portfolio history", detail: String(err) },
      { status: 502 }
    );
  }
}
