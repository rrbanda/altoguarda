/**
 * Trading gate. PostgreSQL is the authority.
 * A missing row, a closed row, or a database error blocks new entries.
 */

import { gateAfterReconciliation, operatorMayOpen } from "@/lib/trading/decision-rules";
import { getControls, saveGate, saveReconciliationVerdict } from "@/lib/services/trading-controls";

export async function isTradingAllowed(): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  try {
    const row = await getControls();
    if (row.gateStatus !== "OPEN") {
      return {
        allowed: false,
        reason: row.gateReason ?? "Trading is closed until a clean reconciliation",
      };
    }
    return { allowed: true };
  } catch {
    return { allowed: false, reason: "Cannot verify trading gate status" };
  }
}

export async function openTradingGate(): Promise<{ opened: boolean; reason: string }> {
  const row = await getControls();
  const decision = operatorMayOpen({
    reconciliationClean: row.lastReconciliationClean,
    reconciliationAt: row.lastReconciliationAt?.getTime() ?? null,
    now: Date.now(),
  });
  if (!decision.opened) return decision;
  await saveGate({ status: "OPEN", source: "RECONCILIATION", reason: "" });
  return decision;
}

export async function closeTradingGate(
  reason: string,
  source: "RECONCILIATION" | "KILL_SWITCH" = "KILL_SWITCH"
): Promise<void> {
  await saveGate({ status: "CLOSED", source, reason });
}

export async function activateKillSwitch(): Promise<void> {
  await closeTradingGate(
    "KILL SWITCH activated — all new orders blocked. Existing protective stops preserved.",
    "KILL_SWITCH"
  );
}

export async function applyReconciliationVerdict(
  discrepancies: Array<{ severity: string }>,
  at: Date = new Date()
): Promise<void> {
  const critical = discrepancies.some((d) => d.severity === "CRITICAL");
  await saveReconciliationVerdict(at, !critical);
  const row = await getControls();
  const next = gateAfterReconciliation(row.gateSource, critical);
  await saveGate(next);
}
