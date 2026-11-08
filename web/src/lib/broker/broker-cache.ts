/**
 * In-memory cache for broker API responses.
 *
 * Prevents Alpaca 429 rate limiting by caching getAccount, getBalances,
 * and getPositions for a short TTL. Multiple concurrent callers get the
 * same inflight promise (deduplication).
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

const DEFAULT_TTL_MS = 10_000; // 10 seconds

export function cachedCall<T>(
  key: string,
  fn: () => Promise<T>,
  ttlMs: number = DEFAULT_TTL_MS,
): Promise<T> {
  const now = Date.now();

  const cached = cache.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.data);
  }

  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = fn()
    .then((data) => {
      cache.set(key, { data, expiresAt: now + ttlMs });
      inflight.delete(key);
      return data;
    })
    .catch((err) => {
      inflight.delete(key);
      // On error, return stale cache if available
      const stale = cache.get(key) as CacheEntry<T> | undefined;
      if (stale) {
        return stale.data;
      }
      throw err;
    });

  inflight.set(key, promise);
  return promise;
}

export function invalidateBrokerCache(key?: string): void {
  if (key) {
    cache.delete(key);
  } else {
    cache.clear();
  }
}
