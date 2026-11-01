/**
 * POST /api/proposals/:id/approve
 * Approve a proposal — validates, checks drift, submits bracket order
 *
 * Bot mode: When PAPER_AUTO_APPROVE=true and TRADING_MODE=PAPER, the agent
 * can auto-approve proposals via API key auth. LIVE mode NEVER allows
 * auto-approve regardless of configuration (AGENTS.md rule #3).
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth, getSession } from "@/lib/api/auth-guard";
import { approveProposal } from "@/lib/services/proposal-service";

function isBotModeEnabled(): boolean {
  const tradingMode = (process.env.TRADING_MODE ?? "PAPER").toUpperCase();
  const autoApprove = process.env.PAPER_AUTO_APPROVE === "true";

  // CRITICAL: LIVE mode NEVER allows auto-approve
  if (tradingMode === "LIVE") return false;

  return tradingMode === "PAPER" && autoApprove;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error, session } = await requireAuth();
  if (error) return error;

  const { id } = await params;

  // Determine if this is a bot-mode auto-approve request
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    // No body is fine for human approvals
  }

  const isAgentCaller = session?.authMethod === "api-key";
  const isBotAutoApprove = body?.approvedBy === "bot-mode-auto";

  // Block auto-approve attempts if bot mode is not enabled
  if (isAgentCaller && isBotAutoApprove && !isBotModeEnabled()) {
    const tradingMode = (process.env.TRADING_MODE ?? "PAPER").toUpperCase();
    console.warn(
      `[proposals] Bot auto-approve BLOCKED for ${id}: ` +
      `TRADING_MODE=${tradingMode}, PAPER_AUTO_APPROVE=${process.env.PAPER_AUTO_APPROVE}`
    );
    return NextResponse.json(
      {
        error: "Auto-approve not allowed",
        detail: tradingMode === "LIVE"
          ? "Auto-approve is permanently disabled in LIVE mode"
          : "Set PAPER_AUTO_APPROVE=true to enable bot mode in PAPER",
      },
      { status: 403 }
    );
  }

  const approverLabel = isAgentCaller && isBotAutoApprove
    ? "bot-mode-auto"
    : session?.sessionId ?? "session";

  try {
    const result = await approveProposal(id, approverLabel);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error(`[proposals] Approve error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to approve proposal" },
      { status: 500 }
    );
  }
}
