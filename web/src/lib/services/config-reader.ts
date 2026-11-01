/**
 * Config Reader — reads strategy config from config_snapshots table
 *
 * Falls back to DEFAULT_RISK_CONFIG if no snapshot exists.
 */

import { db } from "@/lib/db";
import { configSnapshots } from "@/db/schema";
import { desc } from "drizzle-orm";
import { DEFAULT_RISK_CONFIG, type RiskConfig } from "./risk-engine";

/** Get latest config snapshot from DB */
export async function getLatestConfig(): Promise<{
  version: string;
  hash: string;
  config: RiskConfig;
}> {
  try {
    const [latest] = await db
      .select()
      .from(configSnapshots)
      .orderBy(desc(configSnapshots.createdAt))
      .limit(1);

    if (!latest) {
      return {
        version: "default",
        hash: "none",
        config: DEFAULT_RISK_CONFIG,
      };
    }

    // Parse config content — expecting JSON or structured text
    const parsed = tryParseConfig(latest.configContent);

    return {
      version: latest.version,
      hash: latest.configHash,
      config: {
        ...DEFAULT_RISK_CONFIG,
        ...parsed,
      },
    };
  } catch {
    return {
      version: "default",
      hash: "none",
      config: DEFAULT_RISK_CONFIG,
    };
  }
}

/** Try to parse config content into RiskConfig fields */
function tryParseConfig(content: string): Partial<RiskConfig> {
  try {
    return JSON.parse(content) as Partial<RiskConfig>;
  } catch {
    // Not JSON — try to extract known keys
    const result: Partial<RiskConfig> = {};
    const lines = content.split("\n");

    for (const line of lines) {
      const match = line.match(
        /^(\w+)\s*[:=]\s*([0-9.]+)/
      );
      if (!match) continue;

      const [, key, value] = match;
      const num = parseFloat(value);
      if (isNaN(num)) continue;

      switch (key) {
        case "maxHeatNormal":
          result.maxHeatNormal = num;
          break;
        case "maxHeatCautious":
          result.maxHeatCautious = num;
          break;
        case "maxHeatAggressive":
          result.maxHeatAggressive = num;
          break;
        case "dailyLossLimitPct":
          result.dailyLossLimitPct = num;
          break;
        case "maxDrawdownPct":
          result.maxDrawdownPct = num;
          break;
        case "maxPositions":
          result.maxPositions = num;
          break;
        case "maxSinglePositionPct":
          result.maxSinglePositionPct = num;
          break;
        case "maxSectorExposurePct":
          result.maxSectorExposurePct = num;
          break;
      }
    }

    return result;
  }
}

/** List all config versions */
export async function listConfigVersions() {
  return db
    .select({
      id: configSnapshots.id,
      version: configSnapshots.version,
      configHash: configSnapshots.configHash,
      changedBy: configSnapshots.changedBy,
      changeReason: configSnapshots.changeReason,
      createdAt: configSnapshots.createdAt,
    })
    .from(configSnapshots)
    .orderBy(desc(configSnapshots.createdAt));
}
