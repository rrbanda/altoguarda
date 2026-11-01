/**
 * GET /api/settings/bot-mode — bot mode status
 *
 * Returns whether bot mode (autonomous paper trading) is enabled.
 * Bot mode is ONLY available in PAPER mode with PAPER_AUTO_APPROVE=true.
 * LIVE mode NEVER supports auto-approve (AGENTS.md rule #3).
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const tradingMode = (process.env.TRADING_MODE ?? "PAPER").toUpperCase();
  const autoApproveEnv = process.env.PAPER_AUTO_APPROVE === "true";

  // CRITICAL: LIVE mode can never have auto-approve
  const botModeEnabled = tradingMode === "PAPER" && autoApproveEnv;

  return NextResponse.json({
    botModeEnabled,
    tradingMode,
    autoApproveConfigured: autoApproveEnv,
    constraints: {
      liveAutoApprove: false, // Always false — LIVE never auto-approves
      paperAutoApprove: autoApproveEnv,
    },
    description: botModeEnabled
      ? "Bot mode ACTIVE: Agent can auto-approve proposals in PAPER mode. All risk gates still enforced."
      : tradingMode === "LIVE"
        ? "Bot mode DISABLED: Auto-approve is permanently blocked in LIVE mode."
        : "Bot mode INACTIVE: Set PAPER_AUTO_APPROVE=true to enable autonomous paper trading.",
  });
}
