/**
 * POST /api/proposals/:id/reject
 * Reject a proposal
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { rejectProposal } from "@/lib/services/proposal-service";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;

  try {
    await rejectProposal(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error(`[proposals] Reject error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to reject proposal" },
      { status: 500 }
    );
  }
}
