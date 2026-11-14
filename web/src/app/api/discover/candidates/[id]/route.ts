/**
 * GET    /api/discover/candidates/:id           — get single candidate
 * PUT    /api/discover/candidates/:id           — update trade plan
 * DELETE /api/discover/candidates/:id           — reject candidate
 * POST   /api/discover/candidates/:id?action=X  — promote/demote/alert/execute
 *
 * Refs: feature-discovery.md §1, candidate-service.ts
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getCandidate,
  promoteCandidate,
  demoteCandidate,
  rejectCandidate,
  updateTradePlan,
  setAlert,
  markExecuted,
} from "@/lib/services/candidate-service";
import { ensureTradePlanOnPromote, parseMoney } from "@/lib/services/candidate-trade-plan";
import { createProposal, approveProposal } from "@/lib/services/proposal-service";
import { getBroker } from "@/lib/broker";
import { computePositionSize } from "@/lib/services/risk-engine";
import { getResolvedConfig } from "@/lib/services/trading-plan-service";
import { isMechanical } from "@/lib/strategy-templates";
import { bridgeDiscoverToWatchlist, expireWatchlistForCandidate } from "@/lib/services/watchlist-service";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const candidate = await getCandidate(parseInt(id, 10));
  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }
  return NextResponse.json(candidate);
}

/** POST — perform an action (promote, demote, alert, execute) */
export async function POST(req: NextRequest, { params }: Params) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const candidateId = parseInt(id, 10);
  const action = req.nextUrl.searchParams.get("action");

  try {
    switch (action) {
      case "promote": {
        const before = await getCandidate(candidateId);
        const updated = await promoteCandidate(candidateId);
        // B3: when landing on ON_DECK, ensure a trade plan exists
        if (before?.stage === "WATCHLIST" && updated.stage === "ON_DECK") {
          try {
            const { plan, source } = await ensureTradePlanOnPromote(candidateId);
            const refreshed = await getCandidate(candidateId);
            // Bridge to watchlist for price alerts
            try { await bridgeDiscoverToWatchlist(updated); } catch {}
            return NextResponse.json({
              ...refreshed,
              planSource: source,
              suggestedPlan: plan,
            });
          } catch (planErr) {
            console.warn("[discover/promote] plan draft failed:", planErr);
          }
          // Bridge even if plan draft failed
          try { await bridgeDiscoverToWatchlist(updated); } catch {}
        }
        return NextResponse.json(updated);
      }
      case "demote": {
        const updated = await demoteCandidate(candidateId);
        return NextResponse.json(updated);
      }
      case "execute": {
        // Phase E: create linked proposal from plan (human still approves) then mark EXECUTED
        const candidate = await getCandidate(candidateId);
        if (!candidate) {
          return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
        }
        if (candidate.stage !== "ACTIONABLE" && candidate.stage !== "ON_DECK") {
          return NextResponse.json(
            { error: "Only On Deck / Actionable candidates can execute handoff" },
            { status: 422 }
          );
        }

        const entry =
          parseMoney(candidate.planEntry) ??
          (candidate.currentPrice ? parseFloat(candidate.currentPrice) : null);
        let stop = parseMoney(candidate.planStop);
        let target = parseMoney(candidate.planTarget);

        if ((!stop || !target) && entry) {
          const resolved = await getResolvedConfig();
          if (isMechanical(resolved.plan?.automationLevel ?? "assisted")) {
            const rule = resolved.plan?.byosConfig?.rules?.[0];
            const profitPct = rule?.profitTarget ?? 1.0;
            const stopPct = rule?.stopLoss ?? 1.0;
            target = target ?? +(entry * (1 + profitPct / 100)).toFixed(2);
            stop = stop ?? +(entry * (1 - stopPct / 100)).toFixed(2);
          }
        }

        if (!entry || !stop || !target) {
          return NextResponse.json(
            { error: "Trade plan entry/stop/target required before execute handoff" },
            { status: 422 }
          );
        }

        let quantity = candidate.planShares && candidate.planShares > 0
          ? candidate.planShares
          : 0;
        if (quantity === 0) {
          try {
            const balances = await getBroker().getBalances();
            quantity = computePositionSize({
              equity: balances.equity,
              entryPrice: entry,
              stopPrice: stop,
            }).quantity;
          } catch {
            quantity = 1;
          }
        }

        const proposal = await createProposal({
          symbol: candidate.symbol,
          companyName: candidate.companyName ?? undefined,
          side: "BUY",
          setupType: candidate.setupType ?? "SEPA",
          entryPrice: entry,
          stopPrice: stop,
          targetPrice: target,
          quantity,
          rationale: candidate.explanation ?? undefined,
          discoverCandidateId: candidateId,
          analysisMetadata: {
            source: "discover_execute",
            candidateId,
            sepaPassCount: candidate.sepaPassCount,
            baseScore: candidate.baseScore,
          },
        });

        let autoApproved = false;
        if (proposal.riskGateDecision !== "BLOCK") {
          const tradingMode = (process.env.TRADING_MODE ?? "PAPER").toUpperCase();
          const paperAutoApprove = process.env.PAPER_AUTO_APPROVE === "true";
          const resolved = await getResolvedConfig();
          if (isMechanical(resolved.plan?.automationLevel ?? "assisted") && tradingMode === "PAPER" && paperAutoApprove) {
            try {
              const result = await approveProposal(proposal.proposalId, "bot-mode-auto");
              autoApproved = result.success === true;
            } catch (err) {
              console.error(`[execute] auto-approve failed for ${proposal.proposalId}:`, err);
            }
          }
        }

        const updated = await markExecuted(candidateId);
        try { await expireWatchlistForCandidate(candidateId); } catch {}
        return NextResponse.json({
          candidate: updated,
          proposalId: proposal.proposalId,
          riskGateDecision: proposal.riskGateDecision,
          reasons: proposal.reasons,
          autoApproved,
        });
      }
      case "alert": {
        const body = await req.json().catch(() => ({}));
        const price = typeof body.price === "number" ? body.price : null;
        const updated = await setAlert(candidateId, price);
        return NextResponse.json(updated);
      }
      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}. Use: promote, demote, alert, execute` },
          { status: 400 }
        );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Action failed";
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}

/** PUT — update trade plan */
export async function PUT(req: NextRequest, { params }: Params) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const body = await req.json();

  if (!body.entry || !body.stop || !body.target) {
    return NextResponse.json(
      { error: "Trade plan requires entry, stop, and target" },
      { status: 400 }
    );
  }

  try {
    const updated = await updateTradePlan(parseInt(id, 10), {
      entry: body.entry,
      stop: body.stop,
      target: body.target,
      rewardRisk: body.rewardRisk,
      shares: body.shares,
      riskAmount: body.riskAmount,
      riskPct: body.riskPct,
    });
    return NextResponse.json(updated);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Update failed";
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}

/** DELETE — reject with reason */
export async function DELETE(req: NextRequest, { params }: Params) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const reason = body.reason ?? "Rejected by trader";

  try {
    const candidateIdNum = parseInt(id, 10);
    const updated = await rejectCandidate(candidateIdNum, reason);
    try { await expireWatchlistForCandidate(candidateIdNum); } catch {}
    return NextResponse.json(updated);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Rejection failed";
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}
