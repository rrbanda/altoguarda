export type ExperienceLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type RiskAppetite = "CONSERVATIVE" | "MODERATE" | "AGGRESSIVE";
export type TradingGoal = "LEARN" | "GROW" | "INCOME" | "COMPOUND";

export interface TraderProfile {
  experienceLevel: ExperienceLevel;
  capitalAmount: number;
  riskAppetite: RiskAppetite;
  tradingGoal: TradingGoal;
  annualReturnTarget?: number;
  maxAcceptableLossPct?: number;
  completedAt?: string;
  version: number;
}

export const DEFAULT_TRADER_PROFILE: TraderProfile = {
  experienceLevel: "INTERMEDIATE",
  capitalAmount: 100_000,
  riskAppetite: "MODERATE",
  tradingGoal: "GROW",
  version: 1,
};

export function isProfileComplete(raw: unknown): raw is TraderProfile {
  if (!raw || typeof raw !== "object") return false;
  const p = raw as Record<string, unknown>;
  return (
    typeof p.experienceLevel === "string" &&
    typeof p.capitalAmount === "number" &&
    typeof p.riskAppetite === "string" &&
    typeof p.tradingGoal === "string" &&
    typeof p.completedAt === "string"
  );
}

export function parseTraderProfile(raw: unknown): TraderProfile {
  if (!raw || typeof raw !== "object") return DEFAULT_TRADER_PROFILE;
  const p = raw as Record<string, unknown>;
  return {
    experienceLevel: validateEnum(p.experienceLevel, ["BEGINNER", "INTERMEDIATE", "ADVANCED"], "INTERMEDIATE") as ExperienceLevel,
    capitalAmount: typeof p.capitalAmount === "number" && p.capitalAmount > 0 ? p.capitalAmount : DEFAULT_TRADER_PROFILE.capitalAmount,
    riskAppetite: validateEnum(p.riskAppetite, ["CONSERVATIVE", "MODERATE", "AGGRESSIVE"], "MODERATE") as RiskAppetite,
    tradingGoal: validateEnum(p.tradingGoal, ["LEARN", "GROW", "INCOME", "COMPOUND"], "GROW") as TradingGoal,
    annualReturnTarget: typeof p.annualReturnTarget === "number" ? p.annualReturnTarget : undefined,
    maxAcceptableLossPct: typeof p.maxAcceptableLossPct === "number" ? p.maxAcceptableLossPct : undefined,
    completedAt: typeof p.completedAt === "string" ? p.completedAt : undefined,
    version: typeof p.version === "number" ? p.version : 1,
  };
}

function validateEnum(value: unknown, valid: string[], fallback: string): string {
  return typeof value === "string" && valid.includes(value) ? value : fallback;
}

export function formatCapital(amount: number): string {
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${(amount / 1_000).toFixed(0)}K`;
  return `$${amount.toLocaleString()}`;
}

export function profileLabel(p: TraderProfile): string {
  const exp = p.experienceLevel.charAt(0) + p.experienceLevel.slice(1).toLowerCase();
  const risk = p.riskAppetite.charAt(0) + p.riskAppetite.slice(1).toLowerCase();
  return `${risk} ${exp} · ${formatCapital(p.capitalAmount)}`;
}
