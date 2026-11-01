import { NextResponse } from "next/server";
import { getBroker } from "@/lib/broker";

/**
 * Broker health check — does NOT require auth.
 * Used by the HealthDot indicator which loads before login.
 */
export async function GET() {
  try {
    const broker = getBroker();
    const health = await broker.getSessionHealth();

    return NextResponse.json({
      broker: broker.broker,
      ...health,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const brokerName = (() => { try { return getBroker().broker; } catch { return "unknown"; } })();
    return NextResponse.json({
      broker: brokerName,
      connected: false,
      authenticated: false,
      competing: false,
      message: err instanceof Error ? err.message : "Broker unavailable",
      timestamp: new Date().toISOString(),
    });
  }
}
