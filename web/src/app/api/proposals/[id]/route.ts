/**
 * GET    /api/proposals/:id — proposal detail with approval(s)
 * DELETE /api/proposals/:id — delete a proposal (blocks APPROVED)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getProposal, deleteProposal } from "@/lib/services/proposal-service";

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

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;

  try {
    await deleteProposal(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete";
    const status = message.includes("not found") ? 404 : message.includes("Cannot delete") ? 403 : 500;
    console.error(`[proposals] Delete error for ${id}:`, err);
    return NextResponse.json({ error: message }, { status });
  }
}
