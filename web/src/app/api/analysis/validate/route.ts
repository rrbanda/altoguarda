/**
 * GET /api/analysis/validate?symbol=AMZN
 *
 * Quick ticker validation against the broker's asset database.
 * Returns instrument info if valid, 404 if invalid/not found.
 * Used by the UI to validate before triggering an expensive analysis.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbol = req.nextUrl.searchParams.get("symbol")?.trim().toUpperCase();
  if (!symbol || symbol.length > 10 || !/^[A-Z.]{1,10}$/.test(symbol)) {
    return NextResponse.json(
      { valid: false, error: "Invalid ticker format. Use 1-10 uppercase letters." },
      { status: 400 }
    );
  }

  try {
    const broker = getBroker();
    const instrument = await broker.getInstrument(symbol);

    return NextResponse.json({
      valid: true,
      symbol: instrument.symbol,
      exchange: instrument.exchange,
      tradable: instrument.isTradable,
      halted: instrument.isHalted,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";

    // Alpaca returns 404 for unknown tickers
    if (message.includes("404") || message.includes("not found") || message.includes("Not Found")) {
      return NextResponse.json(
        { valid: false, error: `Ticker "${symbol}" not found. Check the symbol and try again.` },
        { status: 404 }
      );
    }

    // Broker connection issue — don't block analysis, just warn
    console.warn(`[analysis/validate] Broker error for ${symbol}:`, message);
    return NextResponse.json(
      { valid: true, symbol, warning: "Could not verify ticker — broker unavailable. Proceeding anyway." },
      { status: 200 }
    );
  }
}
