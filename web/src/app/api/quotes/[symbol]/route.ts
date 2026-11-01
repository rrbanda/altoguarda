/**
 * GET /api/quotes/:symbol
 * Single-symbol quote endpoint
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getQuoteService } from "@/lib/services/quote-service";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { symbol } = await params;
  const sym = symbol.toUpperCase();

  try {
    const quoteService = getQuoteService();
    const quote = await quoteService.getQuote(sym);
    return NextResponse.json(quote);
  } catch (err) {
    console.error(`[quotes] Fetch error for ${sym}:`, err);
    return NextResponse.json(
      { error: `Failed to fetch quote for ${sym}` },
      { status: 502 }
    );
  }
}
