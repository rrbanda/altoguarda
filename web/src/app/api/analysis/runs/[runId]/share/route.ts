import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { createShareToken } from "@/lib/services/analysis-share-service";

export async function POST(
  _req: NextRequest,
  ctx: { params: Promise<{ runId: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { runId } = await ctx.params;
  const token = await createShareToken(runId);

  if (!token) {
    return NextResponse.json({ error: "Analysis run not found" }, { status: 404 });
  }

  return NextResponse.json({ shareUrl: `/shared/analysis/${token}` });
}
