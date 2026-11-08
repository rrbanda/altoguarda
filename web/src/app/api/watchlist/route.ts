/**
 * GET  /api/watchlist — list active items
 * POST /api/watchlist — add a symbol
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { listWatchlist, addToWatchlist } from "@/lib/services/watchlist-service";
import { getTradingPlan } from "@/lib/services/trading-plan-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const items = await listWatchlist();
    return NextResponse.json({ watchlist: items });
  } catch (err) {
    console.error("[watchlist] List error:", err);
    return NextResponse.json(
      { error: "Failed to list watchlist" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();

    if (!body.symbol) {
      return NextResponse.json(
        { error: "Missing required field: symbol" },
        { status: 400 }
      );
    }

    const plan = await getTradingPlan().catch(() => null);
    const planSymbols = plan?.symbols ?? [];
    if (planSymbols.length > 0) {
      const sym = (body.symbol as string).toUpperCase();
      if (!planSymbols.map((s: string) => s.toUpperCase()).includes(sym)) {
        return NextResponse.json(
          { error: `${sym} is not in your trading plan. Add it to your plan first, or update your plan symbols.` },
          { status: 400 }
        );
      }
    }

    const item = await addToWatchlist({
      symbol: body.symbol,
      companyName: body.companyName,
      setupType: body.setupType,
      buyPoint: body.buyPoint ? parseFloat(body.buyPoint) : undefined,
      alertPrice: body.alertPrice ? parseFloat(body.alertPrice) : undefined,
      notes: body.notes,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
    });

    return NextResponse.json(item, { status: 201 });
  } catch (err) {
    console.error("[watchlist] Add error:", err);
    return NextResponse.json(
      { error: "Failed to add to watchlist" },
      { status: 500 }
    );
  }
}
