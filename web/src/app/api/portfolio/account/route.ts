import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import { cachedCall } from "@/lib/broker/broker-cache";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    const [account, balances] = await Promise.all([
      cachedCall("broker:account", () => broker.getAccount()),
      cachedCall("broker:balances", () => broker.getBalances()),
    ]);

    return NextResponse.json({
      accountId: account.accountId.slice(-4),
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
      { error: "Failed to fetch account data" },
      { status: 502 }
    );
  }
}
