/**
 * GET /api/positions?status=OPEN|CLOSED|ALL
 * List tracked positions from the DB (not raw broker positions).
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { db } from "@/lib/db";
import { positions } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const statusParam = req.nextUrl.searchParams.get("status") ?? "OPEN";

  try {
    let query = db.select().from(positions).orderBy(desc(positions.createdAt));

    if (statusParam !== "ALL") {
      query = query.where(eq(positions.status, statusParam)) as typeof query;
    }

    const rows = await query;

    return NextResponse.json({ positions: rows });
  } catch (err) {
    console.error("[positions] List error:", err);
    return NextResponse.json(
      { error: "Failed to list positions" },
      { status: 500 }
    );
  }
}
