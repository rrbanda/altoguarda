/**
 * POST /api/proposals/:id/approve
 * Approve a proposal — validates, checks drift, submits bracket order
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth, getSession } from "@/lib/api/auth-guard";
import { approveProposal } from "@/lib/services/proposal-service";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const session = await getSession();

  try {
    const result = await approveProposal(id, session?.sessionId ?? "session");

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error(`[proposals] Approve error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to approve proposal" },
      { status: 500 }
    );
  }
}
