import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    const [account, balances] = await Promise.all([
      broker.getAccount(),
      broker.getBalances(),
    ]);

    return NextResponse.json({
      accountId: account.accountId.slice(-4), // last 4 only (AGENTS.md rule #7)
      mode: account.mode,
      broker: broker.broker,
      equity: balances.equity,
      buyingPower: balances.buyingPower,
      cash: balances.cash,
      unsettledCash: balances.unsettledCash,
      portfolioValue: balances.portfolioValue,
      dailyPnl: balances.dailyPnl,
      dailyPnlPct: balances.dailyPnlPct,
      lastUpdated: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Portfolio account error:", err);
    return NextResponse.json(
      { error: "Failed to fetch account data", detail: String(err) },
      { status: 502 }
    );
  }
}
