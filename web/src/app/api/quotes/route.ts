/**
 * GET /api/quotes?symbols=AAPL,MSFT,GOOG
 * Batch quote endpoint — returns array of quotes
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getQuoteService } from "@/lib/services/quote-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbolsParam = req.nextUrl.searchParams.get("symbols");
  if (!symbolsParam) {
    return NextResponse.json(
      { error: "Missing ?symbols= parameter" },
      { status: 400 }
    );
  }

  const symbols = symbolsParam
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  if (symbols.length === 0) {
    return NextResponse.json(
      { error: "No valid symbols provided" },
      { status: 400 }
    );
  }

  if (symbols.length > 50) {
    return NextResponse.json(
      { error: "Maximum 50 symbols per request" },
      { status: 400 }
    );
  }

  try {
    const quoteService = getQuoteService();
    const quotes = await quoteService.getQuotes(symbols);
    return NextResponse.json({ quotes });
  } catch (err) {
    console.error("[quotes] Batch fetch error:", err);
    return NextResponse.json(
      { error: "Failed to fetch quotes" },
      { status: 502 }
    );
  }
}
