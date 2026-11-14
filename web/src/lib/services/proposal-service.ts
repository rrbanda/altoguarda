/**
 * Proposal Service — create, approve, reject, expire proposals
 *
 * See: docs/03-contracts/trade-proposal.md
 */

import { db } from "@/lib/db";
import { proposals, approvals } from "@/db/schema";
import { eq, desc, and, lt } from "drizzle-orm";
import { createHash } from "crypto";
import { getBroker } from "@/lib/broker";
import { computeHeat, computeConcentration, computeDailyPnl, evaluateRiskGate, getHeatLimit, type RiskConfig, DEFAULT_RISK_CONFIG } from "./risk-engine";
import { getCurrentRegime } from "./regime-classifier";
import { getLatestConfig } from "./config-reader";
import { getResolvedConfig } from "./trading-plan-service";
import { setupMatchesStrategy } from "@/lib/strategy-templates";
import { positions as positionsTable } from "@/db/schema";
import { submitBracketWithWal } from "./order-service";
import { emitEvent } from "./event-emitter";
import { assertNewEntryAllowed } from "./entry-preflight";
import { resolvePeakEquity } from "./trading-controls";
import { logRiskEvent } from "./risk-events";
import { logBlockedTrade } from "./blocked-trades-service";

const PROPOSAL_TTL_MINUTES = parseInt(
  process.env.APPROVAL_EXPIRY_MINUTES ?? "30",
  10
);
const APPROVAL_TTL_MINUTES = parseInt(
  process.env.APPROVAL_TTL_MINUTES ?? "5",
  10
);
const DRIFT_THRESHOLD_PCT = parseFloat(
  process.env.APPROVAL_ENTRY_DRIFT_MAX_PCT ?? "0.02"
) * 100; // env is decimal (0.02), code uses percent (2.0)

/** Compute approval hash: SHA-256 of immutable order fields */
export function computeApprovalHash(params: {
  symbol: string;
  side: string;
  entryPrice: string;
  stopPrice: string;
  targetPrice: string;
  quantity: number;
  proposalId: string;
  accountId: string;
  mode: string;
}): string {
  const input = [
    params.proposalId,
    params.symbol,
    params.side,
    params.entryPrice,
    params.stopPrice,
    params.targetPrice,
    params.quantity.toString(),
    params.accountId,
    params.mode,
  ].join("|");

  return createHash("sha256").update(input).digest("hex");
}

/** Create a new proposal with risk gate evaluation */
export async function createProposal(params: {
  symbol: string;
  companyName?: string;
  side: "BUY" | "SELL";
  setupType: string;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  quantity: number;
  rationale?: string;
  catalyst?: string;
  // Multi-perspective analysis (TradingAgents-inspired)
  bullCase?: string;
  bearCase?: string;
  debateSummary?: string;
  riskAssessment?: Record<string, unknown>;
  analystReports?: Record<string, unknown>;
  confidence?: string;
  timeHorizon?: string;
  // 5-tier conviction rating + context (TradingAgents v2 features)
  convictionRating?: string;
  instrumentIdentity?: Record<string, unknown>;
  portfolioContextAtPlan?: Record<string, unknown>;
  pastLessonsUsed?: Record<string, unknown>[];
  analysisMetadata?: Record<string, unknown>;
  /** Discover Phase E — link proposal back to pipeline candidate */
  discoverCandidateId?: number;
}): Promise<{ proposalId: string; riskGateDecision: string; reasons: string[] }> {
  const entryGate = await assertNewEntryAllowed();
  if (!entryGate.allowed) {
    return { proposalId: "", riskGateDecision: "BLOCK", reasons: [entryGate.reason] };
  }

  const broker = getBroker();
  const [balances, brokerPositions, regimeData, configData, resolved] = await Promise.all([
    broker.getBalances(),
    broker.getPositions(),
    getCurrentRegime(),
    getLatestConfig(),
    getResolvedConfig().catch(() => null),
  ]);

  const riskConfigResolved = resolved?.riskConfig ?? configData.config;
  const planStrategy = resolved?.plan?.strategy;

  // Compute current risk
  const localPositions = await db
    .select()
    .from(positionsTable)
    .where(eq(positionsTable.status, "OPEN"));

  const currentHeat = computeHeat(
    localPositions.map((p) => ({
      quantity: p.quantity,
      avgEntryPrice: parseFloat(p.avgEntryPrice),
      currentStop: parseFloat(p.currentStop),
    })),
    balances.equity
  );

  const concentration = computeConcentration(brokerPositions, balances.equity);

  // Risk per share
  const riskPerShare = Math.abs(params.entryPrice - params.stopPrice);
  const totalRisk = riskPerShare * params.quantity;
  const riskPct = balances.equity > 0 ? totalRisk / balances.equity : 1;
  const rewardToRisk =
    riskPerShare > 0
      ? Math.abs(params.targetPrice - params.entryPrice) / riskPerShare
      : 0;

  // Compute daily P&L and drawdown for full gate context
  const { totalPnl: dailyPnl } = computeDailyPnl(brokerPositions);
  const peakEquity = await resolvePeakEquity(balances.equity);
  const drawdownPct = peakEquity > 0 ? (peakEquity - balances.equity) / peakEquity : 0;

  // Sector exposure for gate
  const sectorExposure = new Map<string, number>();
  for (const p of localPositions) {
    const sector = p.sector ?? "Unknown";
    sectorExposure.set(sector, (sectorExposure.get(sector) ?? 0) + 1);
  }

  // Evaluate risk gate
  const riskGate = evaluateRiskGate({
    proposalRisk: totalRisk,
    equity: balances.equity,
    currentHeat,
    regime: regimeData.regime,
    positionCount: brokerPositions.length,
    concentration,
    proposedSymbol: params.symbol,
    config: riskConfigResolved,
    rewardToRisk,
    tradeRiskPct: riskPct,
    dailyPnl,
    drawdownPct,
    sectorExposure,
    buyingPower: balances.buyingPower,
    positionCost: params.entryPrice * params.quantity,
  });

  const planAutomation = resolved?.plan?.automationLevel ?? "assisted";
  if (
    planStrategy &&
    planStrategy !== "CUSTOM" &&
    planAutomation !== "mechanical" &&
    params.setupType &&
    !setupMatchesStrategy(params.setupType, planStrategy)
  ) {
    riskGate.reasons.push(
      `Off-strategy: ${params.setupType} is not preferred for ${planStrategy}`
    );
    if (riskGate.decision === "ALLOW" || riskGate.decision === "REQUIRES_REVIEW") {
      riskGate.decision = "BLOCK";
    }
  }

  const expiresAt = new Date(Date.now() + PROPOSAL_TTL_MINUTES * 60 * 1000);

  const [proposal] = await db
    .insert(proposals)
    .values({
      symbol: params.symbol.toUpperCase(),
      companyName: params.companyName,
      side: params.side,
      setupType: params.setupType,
      entryPrice: params.entryPrice.toFixed(4),
      stopPrice: params.stopPrice.toFixed(4),
      targetPrice: params.targetPrice.toFixed(4),
      quantity: params.quantity,
      riskAmount: totalRisk.toFixed(4),
      riskPct: riskPct.toFixed(4),
      rewardToRisk: rewardToRisk.toFixed(2),
      planPayload: params,
      regimeAtPlan: regimeData.regime,
      strategyVersion: configData.version,
      configHash: configData.hash,
      rationale: params.rationale,
      catalyst: params.catalyst,
      heatBefore: currentHeat.toFixed(4),
      heatAfter: riskGate.heatAfter.toFixed(4),
      maxHeat: (riskConfigResolved.maxHeatNormal).toFixed(4),
      positionCountBefore: brokerPositions.length,
      positionCountAfter: brokerPositions.length + 1,
      maxPositions: riskConfigResolved.maxPositions,
      riskGateDecision: riskGate.decision,
      // Multi-perspective analysis
      bullCase: params.bullCase,
      bearCase: params.bearCase,
      debateSummary: params.debateSummary,
      riskAssessment: params.riskAssessment,
      analystReports: params.analystReports,
      confidence: params.confidence,
      timeHorizon: params.timeHorizon,
      // 5-tier conviction + context
      convictionRating: params.convictionRating,
      instrumentIdentity: params.instrumentIdentity,
      portfolioContextAtPlan: params.portfolioContextAtPlan,
      pastLessonsUsed: params.pastLessonsUsed,
      analysisMetadata: params.analysisMetadata,
      strategyAtPlan: planStrategy ?? null,
      discoverCandidateId: params.discoverCandidateId ?? null,
      expiresAt,
      status: riskGate.decision === "BLOCK" ? "BLOCKED" : "PENDING",
    })
    .returning();

  await emitEvent("proposal.created", {
    proposalId: proposal.proposalId,
    symbol: params.symbol,
    decision: riskGate.decision,
  });

  await logRiskEvent(
    riskGate.decision === "BLOCK" ? "GATE_BLOCK" : "GATE_ALLOW",
    {
      proposalId: proposal.proposalId,
      decision: riskGate.decision,
      heat: riskGate.heat,
      heatAfter: riskGate.heatAfter,
      reasons: riskGate.reasons,
      checks: riskGate.checks.filter((c) => !c.passed),
    },
    {
      symbol: params.symbol,
      severity: riskGate.decision === "BLOCK" ? "WARNING" :
        riskGate.decision === "REQUIRES_REVIEW" ? "WARNING" : "INFO",
    }
  );

  if (riskGate.decision === "BLOCK") {
    await logBlockedTrade({
      proposalId: proposal.proposalId,
      symbol: params.symbol,
      setupType: params.setupType,
      entryPrice: params.entryPrice,
      stopPrice: params.stopPrice,
      targetPrice: params.targetPrice,
      quantity: params.quantity,
      riskAmount: totalRisk,
      regime: regimeData.regime,
      heatBefore: currentHeat,
      heatAfter: riskGate.heatAfter,
      heatLimit: getHeatLimit(regimeData.regime, configData.config),
      reasons: riskGate.reasons,
      checks: riskGate.checks.filter((c) => !c.passed),
    }).catch(() => {});
  }

  return {
    proposalId: proposal.proposalId,
    riskGateDecision: riskGate.decision,
    reasons: riskGate.reasons,
  };
}

/** Approve a proposal — creates approval record, checks drift, executes */
export async function approveProposal(
  proposalId: string,
  approvedBy: string
): Promise<{ success: boolean; error?: string; ordersSubmitted?: boolean }> {
  // Fetch proposal
  const [proposal] = await db
    .select()
    .from(proposals)
    .where(eq(proposals.proposalId, proposalId))
    .limit(1);

  if (!proposal) return { success: false, error: "Proposal not found" };
  if (proposal.status !== "PENDING") {
    return { success: false, error: `Proposal is ${proposal.status}, not PENDING` };
  }
  if (new Date(proposal.expiresAt) < new Date()) {
    await db.update(proposals).set({ status: "EXPIRED" }).where(eq(proposals.proposalId, proposalId));
    return { success: false, error: "Proposal has expired" };
  }

  // Drift check uses a live broker quote, then the shared entry preflight.
  let quote;
  try {
    const broker = getBroker();
    quote = await broker.getQuote(proposal.symbol);
    const entry = await assertNewEntryAllowed({
      quote,
      requireQuote: true,
      autoApprove: approvedBy === "bot-mode-auto",
    });
    if (!entry.allowed) {
      return { success: false, error: entry.reason };
    }
    const entryPrice = parseFloat(proposal.entryPrice);
    const driftPct = Math.abs((quote.last - entryPrice) / entryPrice) * 100;

    if (driftPct > DRIFT_THRESHOLD_PCT) {
      await db.update(proposals).set({ status: "CANCELED" }).where(eq(proposals.proposalId, proposalId));
      return {
        success: false,
        error: `Price drifted ${driftPct.toFixed(1)}% (threshold: ${DRIFT_THRESHOLD_PCT}%). Proposal canceled due to price drift.`,
      };
    }
  } catch {
    // If we can't check price, fail closed
    return { success: false, error: "Cannot verify current price for drift check" };
  }

  // Re-evaluate risk gate at approval time (conditions may have changed)
  const broker = getBroker();
  const account = await broker.getAccount();
  const mode = process.env.TRADING_MODE ?? "PAPER";

  try {
    const [balances, brokerPositions, regimeData, resolved] = await Promise.all([
      broker.getBalances(),
      broker.getPositions(),
      getCurrentRegime(),
      getResolvedConfig().catch(() => null),
    ]);
    const approvalConfig = resolved?.riskConfig;
    const localPositions = await db
      .select()
      .from(positionsTable)
      .where(eq(positionsTable.status, "OPEN"));
    const currentHeat = computeHeat(
      localPositions.map((p) => ({
        quantity: p.quantity,
        avgEntryPrice: parseFloat(p.avgEntryPrice),
        currentStop: parseFloat(p.currentStop),
      })),
      balances.equity
    );
    const concentration = computeConcentration(brokerPositions, balances.equity);
    const riskPerShare = Math.abs(parseFloat(proposal.entryPrice) - parseFloat(proposal.stopPrice));
    const riskGate = evaluateRiskGate({
      proposalRisk: riskPerShare * proposal.quantity,
      equity: balances.equity,
      currentHeat,
      regime: regimeData.regime,
      positionCount: brokerPositions.length,
      concentration,
      proposedSymbol: proposal.symbol,
      config: approvalConfig,
    });
    if (riskGate.decision === "BLOCK") {
      return { success: false, error: `Risk gate blocked at approval: ${riskGate.reasons.join(", ")}` };
    }
  } catch {
    return { success: false, error: "Cannot evaluate risk gate at approval time" };
  }

  // Compute approval hash (includes account + mode per ADR-0002)
  const approvalHash = computeApprovalHash({
    symbol: proposal.symbol,
    side: proposal.side,
    entryPrice: proposal.entryPrice,
    stopPrice: proposal.stopPrice,
    targetPrice: proposal.targetPrice,
    quantity: proposal.quantity,
    proposalId,
    accountId: account.accountId,
    mode,
  });

  // Create approval record
  const approvalExpiry = new Date(Date.now() + APPROVAL_TTL_MINUTES * 60 * 1000);
  const [approval] = await db
    .insert(approvals)
    .values({
      proposalId,
      approvalHash,
      approvedBy,
      expiresAt: approvalExpiry,
      status: "ACTIVE",
    })
    .returning();

  // Update proposal status
  await db.update(proposals).set({ status: "APPROVED" }).where(eq(proposals.proposalId, proposalId));

  // Execute: submit bracket order
  try {
    const result = await submitBracketWithWal({
      proposalId,
      approvalId: approval.approvalId,
      symbol: proposal.symbol,
      side: proposal.side as "BUY" | "SELL",
      entryPrice: parseFloat(proposal.entryPrice),
      stopPrice: parseFloat(proposal.stopPrice),
      targetPrice: parseFloat(proposal.targetPrice),
      quantity: proposal.quantity,
      entryOrderType: "LIMIT",
      broker: broker.broker,
      accountId: account.accountId,
      mode,
    });

    // Mark approval as consumed
    await db
      .update(approvals)
      .set({ consumedAt: new Date(), status: "CONSUMED" })
      .where(eq(approvals.approvalId, approval.approvalId));

    // Update proposal status
    await db
      .update(proposals)
      .set({ status: "EXECUTED" })
      .where(eq(proposals.proposalId, proposalId));

    await emitEvent("proposal.executed", {
      proposalId,
      symbol: proposal.symbol,
    });

    return { success: true, ordersSubmitted: result.entryResult.success };
  } catch (err) {
    return {
      success: false,
      error: `Order submission failed: ${err instanceof Error ? err.message : "Unknown"}`,
    };
  }
}

/** Reject a proposal */
export async function rejectProposal(proposalId: string): Promise<void> {
  await db
    .update(proposals)
    .set({ status: "REJECTED" })
    .where(eq(proposals.proposalId, proposalId));

  await emitEvent("proposal.rejected", { proposalId });
}

/** List proposals */
export async function listProposals(filters?: { status?: string; limit?: number }) {
  let query = db.select().from(proposals).orderBy(desc(proposals.createdAt));

  if (filters?.status) {
    query = query.where(eq(proposals.status, filters.status)) as typeof query;
  }

  if (filters?.limit) {
    query = query.limit(filters.limit) as typeof query;
  }

  return query;
}

/** Get a single proposal with its approval */
export async function getProposal(proposalId: string) {
  const [proposal] = await db
    .select()
    .from(proposals)
    .where(eq(proposals.proposalId, proposalId))
    .limit(1);

  if (!proposal) return null;

  const proposalApprovals = await db
    .select()
    .from(approvals)
    .where(eq(approvals.proposalId, proposalId));

  return { ...proposal, approvals: proposalApprovals };
}

/** Delete a proposal — blocks deletion of APPROVED proposals that may have orders */
export async function deleteProposal(proposalId: string): Promise<void> {
  const [proposal] = await db
    .select()
    .from(proposals)
    .where(eq(proposals.proposalId, proposalId))
    .limit(1);

  if (!proposal) throw new Error("Proposal not found");
  if (proposal.status === "APPROVED") {
    throw new Error("Cannot delete an approved proposal — it may have submitted orders");
  }

  // Delete associated approvals first (FK constraint)
  await db.delete(approvals).where(eq(approvals.proposalId, proposalId));
  await db.delete(proposals).where(eq(proposals.proposalId, proposalId));

  await emitEvent("proposal.deleted", { proposalId, symbol: proposal.symbol });
}

/** Expire stale proposals and approvals */
export async function expireStaleProposals(): Promise<number> {
  const now = new Date();

  const result = await db
    .update(proposals)
    .set({ status: "EXPIRED" })
    .where(
      and(eq(proposals.status, "PENDING"), lt(proposals.expiresAt, now))
    );

  // Also expire stale approvals
  await db
    .update(approvals)
    .set({ status: "EXPIRED" })
    .where(
      and(eq(approvals.status, "ACTIVE"), lt(approvals.expiresAt, now))
    );

  return result.rowCount ?? 0;
}
