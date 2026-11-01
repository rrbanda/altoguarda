import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  return NextResponse.json({
    authenticated: true,
    sessionId: session.sessionId.slice(0, 8) + "...",
    expiresAt: session.expiresAt.toISOString(),
    mode: process.env.TRADING_MODE ?? "PAPER",
  });
}
