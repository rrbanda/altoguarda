/**
 * GET /api/discover/suggestions — auto-promote suggestions (Phase D2)
 */

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getPromoteSuggestions } from "@/lib/services/discover-suggestions";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const suggestions = await getPromoteSuggestions();
    return NextResponse.json({ suggestions });
  } catch (err) {
    console.error("[discover/suggestions]", err);
    return NextResponse.json(
      { error: "Failed to load suggestions" },
      { status: 500 }
    );
  }
}
