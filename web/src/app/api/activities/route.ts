import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import type { AccountActivityParams } from "@/lib/broker/types";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getAccountActivities) {
      return NextResponse.json(
        { error: "Account activities not supported by this broker" },
        { status: 501 }
      );
    }

    const { searchParams } = new URL(req.url);
    const params: AccountActivityParams = {};
    if (searchParams.has("activity_types"))
      params.activity_types = searchParams.get("activity_types")!;
    if (searchParams.has("date")) params.date = searchParams.get("date")!;
    if (searchParams.has("after")) params.after = searchParams.get("after")!;
    if (searchParams.has("until")) params.until = searchParams.get("until")!;
    if (searchParams.has("direction"))
      params.direction = searchParams.get("direction") as "asc" | "desc";
    if (searchParams.has("page_size"))
      params.page_size = parseInt(searchParams.get("page_size")!, 10);
    if (searchParams.has("page_token"))
      params.page_token = searchParams.get("page_token")!;

    const activities = await broker.getAccountActivities(params);
    return NextResponse.json({ activities, count: activities.length });
  } catch (err) {
    console.error("Account activities error:", err);
    return NextResponse.json(
      { error: "Failed to fetch account activities", detail: String(err) },
      { status: 502 }
    );
  }
}
