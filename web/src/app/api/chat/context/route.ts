import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { listProposals } from "@/lib/services/proposal-service";
import { getUnreadAlertCount } from "@/lib/services/alert-service";
import { getControls } from "@/lib/services/trading-controls";
import { computeDiscoverFunnel } from "@/lib/services/discover-funnel";
import { getTradingPlan } from "@/lib/services/trading-plan-service";
import { isProfileComplete } from "@/lib/trader-profile";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const now = new Date();
  const etHour = getETHour(now);
  const dayOfWeek = getETDayOfWeek(now);

  let timeOfDay: "pre_market" | "market_hours" | "after_hours" | "weekend";
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    timeOfDay = "weekend";
  } else if (etHour < 9.5) {
    timeOfDay = "pre_market";
  } else if (etHour < 16) {
    timeOfDay = "market_hours";
  } else {
    timeOfDay = "after_hours";
  }

  const [proposalList, alertCount, controls, funnel, positionCount, tradingPlan] =
    await Promise.all([
      listProposals({ status: "PENDING" }).catch(() => []),
      getUnreadAlertCount().catch(() => 0),
      getControls().catch(() => null),
      computeDiscoverFunnel().catch(() => null),
      db
        .execute(
          sql`SELECT count(*)::int AS c FROM tracked_positions WHERE status = 'OPEN'`
        )
        .then((r) => {
          const rows = r.rows ?? r;
          return Number((rows as Record<string, unknown>[])[0]?.c ?? 0);
        })
        .catch(() => 0),
      getTradingPlan().catch(() => null),
    ]);

  const regime = controls?.regime ?? "UNKNOWN";

  const hasTradingPlan =
    tradingPlan !== null &&
    tradingPlan.id !== "" &&
    tradingPlan.symbols.length > 0;

  const hasTraderProfile = tradingPlan !== null && isProfileComplete(tradingPlan.traderProfile);

  return NextResponse.json({
    timeOfDay,
    positionCount,
    nearStopCount: 0,
    pendingProposals: Array.isArray(proposalList) ? proposalList.length : 0,
    actionableCandidates: funnel?.stages?.ACTIONABLE ?? 0,
    lastScanAgeMinutes: null,
    regime,
    criticalAlerts: alertCount,
    hasTradingPlan,
    hasTraderProfile,
  });
}

function getETHour(date: Date): number {
  const utcH = date.getUTCHours();
  const utcM = date.getUTCMinutes();
  const offset = isEDT(date) ? -4 : -5;
  let etH = utcH + offset;
  if (etH < 0) etH += 24;
  return etH + utcM / 60;
}

function getETDayOfWeek(date: Date): number {
  const offset = isEDT(date) ? -4 : -5;
  const etDate = new Date(date.getTime() + offset * 3600_000);
  return etDate.getUTCDay();
}

function isEDT(date: Date): boolean {
  const year = date.getUTCFullYear();
  const marchSecondSun = secondSunday(year, 2);
  const novFirstSun = firstSunday(year, 10);
  return date >= marchSecondSun && date < novFirstSun;
}

function secondSunday(year: number, month: number): Date {
  const d = new Date(Date.UTC(year, month, 1));
  const day = d.getUTCDay();
  const first = day === 0 ? 1 : 8 - day;
  return new Date(Date.UTC(year, month, first + 7, 7));
}

function firstSunday(year: number, month: number): Date {
  const d = new Date(Date.UTC(year, month, 1));
  const day = d.getUTCDay();
  const first = day === 0 ? 1 : 8 - day;
  return new Date(Date.UTC(year, month, first, 6));
}
