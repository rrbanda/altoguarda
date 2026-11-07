/**
 * Proves the trading gate and equity peak follow PostgreSQL.
 * Redis contents cannot open the gate or change the peak.
 *
 * Requires TRADING_TEST_DATABASE_URL. Optional TRADING_TEST_REDIS_URL.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import Redis from "ioredis";

const databaseUrl = process.env.TRADING_TEST_DATABASE_URL;
const redisUrl = process.env.TRADING_TEST_REDIS_URL;

describe.skipIf(!databaseUrl)("trading controls persist without Redis", () => {
  let client: Client;
  let redis: Redis | null = null;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    client = new Client({ connectionString: databaseUrl });
    await client.connect();
    await client.query(`
      CREATE TABLE IF NOT EXISTS alerts (
        id bigserial PRIMARY KEY,
        severity text NOT NULL,
        category text NOT NULL,
        title text NOT NULL,
        message text NOT NULL,
        symbol text,
        action_label text,
        action_href text,
        acknowledged boolean NOT NULL DEFAULT false,
        acknowledged_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS risk_snapshots (
        id bigserial PRIMARY KEY,
        captured_at timestamptz NOT NULL DEFAULT now(),
        equity numeric(14, 2) NOT NULL,
        peak_equity numeric(14, 2) NOT NULL,
        heat numeric(8, 6) NOT NULL,
        heat_limit numeric(8, 6) NOT NULL,
        drawdown_pct numeric(8, 6) NOT NULL,
        position_count integer NOT NULL,
        regime text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    const migration = path.resolve(__dirname, "../db/migrations/0008_trading_controls.sql");
    await client.query(readFileSync(migration, "utf8"));
    if (redisUrl) {
      redis = new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
      await redis.connect();
    }
  });

  afterAll(async () => {
    await client?.end();
    redis?.disconnect();
  });

  async function resetRow(): Promise<void> {
    await client.query(`
      UPDATE trading_controls
      SET gate_status = 'CLOSED',
          gate_reason = 'Awaiting a clean reconciliation',
          gate_source = 'STARTUP',
          peak_equity = NULL,
          last_reconciliation_at = NULL,
          last_reconciliation_clean = NULL,
          regime = NULL,
          regime_as_of = NULL,
          regime_payload = NULL
      WHERE id = 1
    `);
  }

  it("stays closed across a missing row, a Redis flush, and a new database session", async () => {
    await resetRow();
    const { isTradingAllowed } = await import("@/lib/services/trading-gate");
    if (redis) {
      await redis.set("trading:gate", "OPEN");
      await redis.set("risk:peak_equity", "1");
      await redis.flushall();
    }
    const closed = await isTradingAllowed();
    expect(closed.allowed).toBe(false);

    await client.query("DELETE FROM trading_controls WHERE id = 1");
    const recreated = await isTradingAllowed();
    expect(recreated.allowed).toBe(false);

    const second = new Client({ connectionString: databaseUrl });
    await second.connect();
    const { rows } = await second.query("SELECT gate_status FROM trading_controls WHERE id = 1");
    await second.end();
    expect(rows[0].gate_status).toBe("CLOSED");
  });

  it("keeps a kill switch closed after a clean reconciliation and opens a startup gate", async () => {
    await resetRow();
    const { activateKillSwitch, applyReconciliationVerdict, isTradingAllowed } = await import(
      "@/lib/services/trading-gate"
    );
    await activateKillSwitch();
    await applyReconciliationVerdict([]);
    expect((await isTradingAllowed()).allowed).toBe(false);

    await resetRow();
    await applyReconciliationVerdict([]);
    expect((await isTradingAllowed()).allowed).toBe(true);

    await applyReconciliationVerdict([{ severity: "CRITICAL" }]);
    const blocked = await isTradingAllowed();
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toContain("Critical reconciliation mismatch");
  });

  it("does not lower the equity peak to the current equity", async () => {
    await resetRow();
    await client.query(`
      INSERT INTO risk_snapshots (
        equity, peak_equity, heat, heat_limit, drawdown_pct, position_count, regime
      ) VALUES (900, 5000, 0, 0.03, 0, 0, 'MODERATE')
    `);
    const { resolvePeakEquity } = await import("@/lib/services/trading-controls");
    expect(await resolvePeakEquity(1000)).toBe(5000);
    expect(await resolvePeakEquity(6000)).toBe(6000);
    if (redis) await redis.flushall();
    expect(await resolvePeakEquity(1000)).toBe(6000);
  });
});
