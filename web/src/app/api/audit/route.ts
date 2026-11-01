/**
 * GET /api/audit?type=...&limit=100&offset=0
 * GET /api/audit?verify=true — verify hash chain integrity
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { queryAuditTrail, verifyHashChain } from "@/lib/services/audit-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const params = req.nextUrl.searchParams;

  // Hash chain verification mode
  if (params.get("verify") === "true") {
    try {
      const result = await verifyHashChain(500);
      return NextResponse.json(result);
    } catch (err) {
      console.error("[audit] Verification error:", err);
      return NextResponse.json(
        { error: "Failed to verify hash chain" },
        { status: 500 }
      );
    }
  }

  // Query mode
  const eventType = params.get("type") ?? undefined;
  const limit = Math.min(parseInt(params.get("limit") ?? "100", 10), 500);
  const offset = parseInt(params.get("offset") ?? "0", 10);

  try {
    const events = await queryAuditTrail({ eventType, limit, offset });
    return NextResponse.json({ events, limit, offset });
  } catch (err) {
    console.error("[audit] Query error:", err);
    return NextResponse.json(
      { error: "Failed to query audit trail" },
      { status: 500 }
    );
  }
}
