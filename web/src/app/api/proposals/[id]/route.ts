/**
 * GET /api/proposals/:id — proposal detail with approval(s)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getProposal } from "@/lib/services/proposal-service";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;

  try {
    const proposal = await getProposal(id);
    if (!proposal) {
      return NextResponse.json(
        { error: "Proposal not found" },
        { status: 404 }
      );
    }
    return NextResponse.json(proposal);
  } catch (err) {
    console.error(`[proposals] Detail error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to fetch proposal" },
      { status: 500 }
    );
  }
}
