/**
 * Trading Gate — global gate that blocks new orders until reconciliation passes
 *
 * Must be checked before any order submission or proposal approval.
 */

import { redis } from "@/lib/redis";

const GATE_KEY = "trading:gate";
const GATE_REASON_KEY = "trading:gate_reason";

export type GateStatus = "OPEN" | "CLOSED";

/** Check if trading is allowed */
export async function isTradingAllowed(): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  try {
    const status = await redis.get(GATE_KEY);
    if (status === "CLOSED") {
      const reason =
        (await redis.get(GATE_REASON_KEY)) ?? "Trading is currently halted";
      return { allowed: false, reason };
    }
    return { allowed: true };
  } catch {
    // If Redis is down, fail closed
    return { allowed: false, reason: "Cannot verify trading gate status" };
  }
}

/** Open the trading gate */
export async function openTradingGate(): Promise<void> {
  await redis.set(GATE_KEY, "OPEN");
  await redis.del(GATE_REASON_KEY);
}

/** Close the trading gate */
export async function closeTradingGate(reason: string): Promise<void> {
  await redis.set(GATE_KEY, "CLOSED");
  await redis.set(GATE_REASON_KEY, reason);
}

/** Kill switch — close gate + reason */
export async function activateKillSwitch(): Promise<void> {
  await closeTradingGate(
    "KILL SWITCH activated — all new orders blocked. Existing protective stops preserved."
  );
}
