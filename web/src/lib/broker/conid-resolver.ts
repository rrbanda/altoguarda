/**
 * IBKR ConID Resolver
 *
 * Resolves ticker symbols to IBKR contract IDs (conid).
 * conid must be resolved BEFORE any order submission.
 * Orders with ticker symbols instead of conid will be rejected.
 *
 * See: docs/03-contracts/broker-adapter.md — GAP-B3
 */

import { redis } from "@/lib/redis";

const CACHE_TTL = 86400; // 24 hours
const CACHE_PREFIX = "conid:";

export class ConidResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConidResolutionError";
  }
}

export class ConidResolver {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  /**
   * Resolve a ticker symbol to an IBKR conid.
   * Uses Redis cache with 24h TTL.
   */
  async resolve(symbol: string): Promise<number> {
    // Check Redis cache
    const cached = await redis.get(`${CACHE_PREFIX}${symbol}`);
    if (cached) return parseInt(cached, 10);

    // Search IBKR contract database
    const searchRes = await fetch(
      `${this.baseUrl}/v1/api/iserver/secdef/search`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, name: true }),
      }
    );

    if (!searchRes.ok) {
      throw new ConidResolutionError(
        `IBKR contract search failed for ${symbol}: ${searchRes.status}`
      );
    }

    const results: Array<{
      conid: number;
      companyName: string;
      description: string;
      symbol: string;
      assetClass: string;
      sections?: Array<{ secType: string; exchange: string }>;
    }> = await searchRes.json();

    // Filter to US equities (STK)
    const usEquities = results.filter(
      (r) =>
        r.assetClass === "STK" ||
        r.sections?.some((s) => s.secType === "STK")
    );

    if (usEquities.length === 0) {
      throw new ConidResolutionError(
        `No US equity found for symbol: ${symbol}`
      );
    }

    // Prefer exact symbol match
    const exactMatch = usEquities.find(
      (r) => r.symbol?.toUpperCase() === symbol.toUpperCase()
    );
    const selected = exactMatch ?? usEquities[0];
    const conid = selected.conid;

    if (!conid) {
      throw new ConidResolutionError(
        `conid is missing for ${symbol} in IBKR response`
      );
    }

    // Cache in Redis
    await redis.setex(`${CACHE_PREFIX}${symbol}`, CACHE_TTL, conid.toString());

    return conid;
  }

  /**
   * Resolve multiple symbols. Returns a Map<symbol, conid>.
   * Failures for individual symbols are logged but don't block others.
   */
  async resolveMany(
    symbols: string[]
  ): Promise<Map<string, number>> {
    const results = new Map<string, number>();

    for (const symbol of symbols) {
      try {
        const conid = await this.resolve(symbol);
        results.set(symbol, conid);
      } catch (err) {
        console.error(`ConID resolution failed for ${symbol}:`, err);
      }
    }

    return results;
  }

  /**
   * Invalidate cached conid for a symbol.
   */
  async invalidate(symbol: string): Promise<void> {
    await redis.del(`${CACHE_PREFIX}${symbol}`);
  }
}
