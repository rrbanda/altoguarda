import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getNews) {
      return NextResponse.json(
        { error: "News not supported by this broker" },
        { status: 501 }
      );
    }

    const { searchParams } = new URL(req.url);
    const params: { symbols?: string; start?: string; end?: string; limit?: number } = {};
    if (searchParams.has("symbols")) params.symbols = searchParams.get("symbols")!;
    if (searchParams.has("start")) params.start = searchParams.get("start")!;
    if (searchParams.has("end")) params.end = searchParams.get("end")!;
    if (searchParams.has("limit")) params.limit = parseInt(searchParams.get("limit")!, 10);

    const news = await broker.getNews(params);
    return NextResponse.json({ news, count: news.length });
  } catch (err) {
    console.error("News error:", err);
    return NextResponse.json(
      { error: "Failed to fetch news", detail: String(err) },
      { status: 502 }
    );
  }
}
