import { db } from "@/lib/db";
import { tradingPlans } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import type { RiskConfig } from "./risk-engine";
import { DEFAULT_RISK_CONFIG } from "./risk-engine";
import type { TraderProfile } from "@/lib/trader-profile";
import { parseTraderProfile } from "@/lib/trader-profile";
import { resolveThresholdProfile, type ThresholdProfile } from "@/lib/threshold-profile";
import { getLatestConfig } from "./config-reader";
import type { AutomationLevel, ByosConfig } from "@/types/trading";
import { getTemplateById } from "@/lib/strategy-templates";

export interface TradingPlan {
  id: string;
  name: string;
  symbols: string[];
  strategy: string;
  automationLevel: AutomationLevel;
  byosConfig: ByosConfig | null;
  riskOverrides: Partial<RiskConfig>;
  traderProfile: TraderProfile;
  notes: string | null;
  isConfigured: boolean;
  updatedAt: Date;
  createdAt: Date;
}

const VALID_AUTOMATION_LEVELS = new Set<AutomationLevel>(["manual", "assisted", "mechanical", "autonomous"]);

const DEFAULT_PLAN: Omit<TradingPlan, "id" | "updatedAt" | "createdAt"> = {
  name: "My Strategy",
  symbols: [],
  strategy: "MOMENTUM_BREAKOUT",
  automationLevel: "assisted",
  byosConfig: null,
  riskOverrides: {},
  traderProfile: parseTraderProfile({}),
  notes: null,
  isConfigured: false,
};

function rowToPlan(row: typeof tradingPlans.$inferSelect): TradingPlan {
  const rawLevel = (row as Record<string, unknown>).automationLevel as string | undefined;
  const automationLevel: AutomationLevel =
    rawLevel && VALID_AUTOMATION_LEVELS.has(rawLevel as AutomationLevel)
      ? (rawLevel as AutomationLevel)
      : "assisted";
  const rawByos = (row as Record<string, unknown>).byosConfig;
  return {
    id: row.id,
    name: row.name,
    symbols: Array.isArray(row.symbols) ? (row.symbols as string[]) : [],
    strategy: row.strategy,
    automationLevel,
    byosConfig: rawByos ? (rawByos as ByosConfig) : null,
    riskOverrides: (row.riskOverrides ?? {}) as Partial<RiskConfig>,
    traderProfile: parseTraderProfile(row.traderProfile),
    notes: row.notes,
    isConfigured: true,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

export async function getTradingPlan(): Promise<TradingPlan> {
  const [row] = await db
    .select()
    .from(tradingPlans)
    .orderBy(desc(tradingPlans.createdAt))
    .limit(1);

  if (!row) {
    return {
      ...DEFAULT_PLAN,
      id: "",
      updatedAt: new Date(),
      createdAt: new Date(),
    };
  }

  return rowToPlan(row);
}

const MAX_SYMBOLS = 50;
const SYMBOL_RE = /^[A-Z]{1,5}$/;

const VALID_RISK_KEYS = new Set<keyof RiskConfig>([
  "maxHeatNormal",
  "maxHeatCautious",
  "maxHeatAggressive",
  "dailyLossLimitPct",
  "maxDrawdownPct",
  "maxPositions",
  "maxSinglePositionPct",
  "maxSectorExposurePct",
  "riskPctRiskOn",
  "riskPctCautious",
  "riskPctMax",
  "drawdownPausePct",
  "drawdownHardStopPct",
  "minRewardToRisk",
  "maxTradeRiskPct",
  "requireMarketOpen",
  "maxSectorPositions",
  "approvalExpiryMinutes",
  "entryDriftMaxPct",
]);

export async function upsertTradingPlan(input: {
  name?: string;
  symbols?: string[];
  strategy?: string;
  automationLevel?: string;
  byosConfig?: ByosConfig | null;
  riskOverrides?: Record<string, unknown>;
  traderProfile?: Record<string, unknown>;
  notes?: string | null;
}): Promise<TradingPlan> {
  const current = await getTradingPlan();

  const symbols = input.symbols
    ? input.symbols
        .map((s) => s.toUpperCase().trim())
        .filter((s) => s.length > 0)
        .slice(0, MAX_SYMBOLS)
    : current.symbols;

  for (const s of symbols) {
    if (!SYMBOL_RE.test(s)) {
      throw new Error(`Invalid symbol: ${s}. Use 1-5 uppercase letters.`);
    }
  }

  const riskOverrides: Partial<RiskConfig> = {};
  const overrideInput = input.riskOverrides ?? current.riskOverrides;
  for (const [k, v] of Object.entries(overrideInput)) {
    if (VALID_RISK_KEYS.has(k as keyof RiskConfig)) {
      (riskOverrides as Record<string, unknown>)[k] = v;
    }
  }

  const traderProfile = input.traderProfile
    ? parseTraderProfile({ ...current.traderProfile, ...input.traderProfile })
    : current.traderProfile;

  const newLevel = input.automationLevel && VALID_AUTOMATION_LEVELS.has(input.automationLevel as AutomationLevel)
    ? (input.automationLevel as AutomationLevel)
    : undefined;

  const values: Record<string, unknown> = {
    name: input.name ?? current.name,
    symbols: [...new Set(symbols)],
    strategy: input.strategy ?? current.strategy,
    automationLevel: newLevel ?? current.automationLevel,
    byosConfig: input.byosConfig !== undefined ? input.byosConfig : current.byosConfig,
    riskOverrides,
    traderProfile,
    notes: input.notes !== undefined ? input.notes : current.notes,
    updatedAt: new Date(),
  };

  if (current.id) {
    const [updated] = await db
      .update(tradingPlans)
      .set(values)
      .where(eq(tradingPlans.id, current.id))
      .returning();

    return rowToPlan(updated ?? current);
  }

  const [inserted] = await db
    .insert(tradingPlans)
    .values(values)
    .returning();

  return rowToPlan(inserted);
}

export async function getPlanSymbols(): Promise<string[]> {
  const plan = await getTradingPlan();
  return plan.symbols;
}

export interface ResolvedConfig {
  riskConfig: RiskConfig;
  thresholds: ThresholdProfile;
  plan: TradingPlan;
}

export async function getResolvedConfig(): Promise<ResolvedConfig> {
  const [plan, configData] = await Promise.all([
    getTradingPlan(),
    getLatestConfig(),
  ]);

  const thresholds = resolveThresholdProfile(plan.traderProfile);

  const profileRisk: Partial<RiskConfig> = {
    maxHeatNormal: thresholds.maxHeatNormal,
    maxHeatCautious: thresholds.maxHeatCautious,
    dailyLossLimitPct: thresholds.dailyLossLimitPct,
    maxDrawdownPct: thresholds.maxDrawdownPct,
    riskPctRiskOn: thresholds.riskPctRiskOn,
    riskPctCautious: thresholds.riskPctCautious,
    minRewardToRisk: thresholds.minRewardToRisk,
    maxPositions: thresholds.maxPositions,
  };

  const template = getTemplateById(plan.strategy);
  const templateRisk: Partial<RiskConfig> = template.riskPreset;

  const riskConfig: RiskConfig = {
    ...(configData.config ?? DEFAULT_RISK_CONFIG),
    ...profileRisk,
    ...templateRisk,
    ...(plan.riskOverrides as Partial<RiskConfig>),
  };

  return { riskConfig, thresholds, plan };
}
