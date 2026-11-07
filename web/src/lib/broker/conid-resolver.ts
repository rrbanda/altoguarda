/**
 * IBKR ConID Resolver
 *
 * Resolves ticker symbols to IBKR contract IDs (conid).
 * conid must be resolved BEFORE any order submission.
 * Orders with ticker symbols instead of conid will be rejected.
 *
 * See: docs/03-contracts/broker-adapter.md — GAP-B3
 */

const CACHE_TTL_MS = 86_400_000;
const conidCache = new Map<string, { conid: number; at: number }>();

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
   * Uses an in-process cache with a 24 hour TTL. A cache miss still resolves.
   */
  async resolve(symbol: string): Promise<number> {
    const cached = conidCache.get(symbol);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.conid;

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

    conidCache.set(symbol, { conid, at: Date.now() });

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
    conidCache.delete(symbol);
  }
}
