/**
 * Redis connection — ioredis singleton
 *
 * Used for: quote caching, circuit breaker state, regime cache,
 * health status, data freshness timestamps, pub/sub events.
 */

import Redis from "ioredis";

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

function getRedis(): Redis {
  if (!globalForRedis.redis) {
    const url = process.env.REDIS_URL;
    if (!url) {
      throw new Error(
        "REDIS_URL is not set. Copy .env.example to .env.local and configure it."
      );
    }
    globalForRedis.redis = new Redis(url, {
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        if (times > 5) return null; // stop retrying
        return Math.min(times * 200, 2000);
      },
      lazyConnect: true,
    });
  }
  return globalForRedis.redis;
}

/** Lazy Redis proxy — only connects on first use */
export const redis: Redis = new Proxy({} as Redis, {
  get(_target, prop) {
    return (getRedis() as unknown as Record<string | symbol, unknown>)[prop];
  },
});

export type RedisClient = typeof redis;
