import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";

/**
 * GET  /api/portfolio/config — read Alpaca account configuration
 * PATCH /api/portfolio/config — update Alpaca account configuration
 */
export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.getAccountConfig) {
      return NextResponse.json(
        { error: "Account config not supported by this broker" },
        { status: 501 }
      );
    }

    const config = await broker.getAccountConfig();
    return NextResponse.json(config);
  } catch (err) {
    console.error("Account config GET error:", err);
    return NextResponse.json(
      { error: "Failed to fetch account config", detail: String(err) },
      { status: 502 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    if (!broker.updateAccountConfig) {
      return NextResponse.json(
        { error: "Account config update not supported by this broker" },
        { status: 501 }
      );
    }

    const body = await req.json();
    const config = await broker.updateAccountConfig(body);
    return NextResponse.json(config);
  } catch (err) {
    console.error("Account config PATCH error:", err);
    return NextResponse.json(
      { error: "Failed to update account config", detail: String(err) },
      { status: 502 }
    );
  }
}
