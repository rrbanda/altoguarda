/**
 * GET /api/settings/mode — server-authoritative trading mode
 *
 * Per AGENTS.md rule #3: UI cannot change mode. Server env is authoritative.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const mode = process.env.TRADING_MODE ?? "PAPER";

  // Detect broker from env
  const isAlpaca = !!(process.env.ALPACA_KEY_ID && process.env.ALPACA_SECRET_KEY);
  const broker = isAlpaca ? "alpaca" : "ibkr";
  const accountId = isAlpaca
    ? (process.env.ALPACA_KEY_ID ?? "")
    : (process.env.IBKR_ACCOUNT_ID ?? "");
  // Mask to last 4 digits per AGENTS.md rule #7
  const maskedAccountId = accountId
    ? `****${accountId.slice(-4)}`
    : "Not configured";

  return NextResponse.json({
    mode,
    broker,
    accountId: maskedAccountId,
    serverControlled: true,
    message:
      mode === "PAPER"
        ? `Running in PAPER mode. All orders go to ${broker} paper account.`
        : "LIVE mode requires verified human approval for every order.",
  });
}
