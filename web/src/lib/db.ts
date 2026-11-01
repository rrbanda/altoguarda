/**
 * Database connection — Drizzle ORM + node-postgres
 *
 * Singleton pattern: one pool per process, reused across requests.
 * Next.js API routes in dev mode may hot-reload, so we store the
 * instance on globalThis to survive HMR.
 */

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";

const globalForDb = globalThis as unknown as {
  pgPool: Pool | undefined;
};

function getPool(): Pool {
  if (!globalForDb.pgPool) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL is not set. Copy .env.example to .env.local and configure it."
      );
    }
    globalForDb.pgPool = new Pool({
      connectionString: url,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return globalForDb.pgPool;
}

export const db = drizzle(getPool(), { schema });

export type Database = typeof db;
