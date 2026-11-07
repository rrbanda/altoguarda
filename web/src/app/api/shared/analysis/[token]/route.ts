import { NextRequest, NextResponse } from "next/server";
import { getSharedAnalysis } from "@/lib/services/analysis-share-service";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ token: string }> }
) {
  const { token } = await ctx.params;
  const analysis = await getSharedAnalysis(token);

  if (!analysis) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(analysis, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
