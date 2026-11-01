/**
 * Database connection — Drizzle ORM + node-postgres
 *
 * Lazy singleton: the pool + drizzle instance are created on first use,
 * not at import time. This allows Next.js to prerender pages during
 * `next build` without a DATABASE_URL (the DB is only needed at runtime).
 */

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";

const globalForDb = globalThis as unknown as {
  pgPool: Pool | undefined;
  drizzleInstance: NodePgDatabase<typeof schema> | undefined;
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

function getDb(): NodePgDatabase<typeof schema> {
  if (!globalForDb.drizzleInstance) {
    globalForDb.drizzleInstance = drizzle(getPool(), { schema });
  }
  return globalForDb.drizzleInstance;
}

/** Lazy database proxy — only connects on first actual query */
export const db: NodePgDatabase<typeof schema> = new Proxy(
  {} as NodePgDatabase<typeof schema>,
  {
    get(_target, prop) {
      return (getDb() as unknown as Record<string | symbol, unknown>)[prop];
    },
  }
);

/** Get the real (non-proxied) Drizzle instance — needed for Auth.js adapter */
export function getRealDb(): NodePgDatabase<typeof schema> {
  return getDb();
}

export type Database = typeof db;
