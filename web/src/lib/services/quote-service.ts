/**
 * Quote Service — fetch quotes from IBKR, cache in Redis
 *
 * TTL: 5 seconds for individual quotes, 3 seconds for batch.
 * Falls back to broker adapter if Redis miss.
 */

import { getBroker } from "@/lib/broker";
import { redis } from "@/lib/redis";
import type { BrokerQuote } from "@/lib/broker/types";
import { recordFreshness } from "@/lib/services/health-service";

const QUOTE_TTL = 5; // seconds
const BATCH_TTL = 3;
const CACHE_PREFIX = "quote:";

export class QuoteService {
  /** Fetch a single quote — Redis first, then IBKR */
  async getQuote(symbol: string): Promise<BrokerQuote> {
    const cached = await this.fromCache(symbol);
    if (cached) return cached;

    const broker = getBroker();
    const quote = await broker.getQuote(symbol);
    await recordFreshness("quotes");
    await this.toCache(symbol, quote, QUOTE_TTL);
    return quote;
  }

  /** Fetch multiple quotes — batch IBKR call, cache individually */
  async getQuotes(symbols: string[]): Promise<BrokerQuote[]> {
    if (symbols.length === 0) return [];

    // Check cache for all
    const results: (BrokerQuote | null)[] = await Promise.all(
      symbols.map((s) => this.fromCache(s))
    );

    const missingSymbols: string[] = [];
    const missingIndices: number[] = [];
    results.forEach((r, i) => {
      if (!r) {
        missingSymbols.push(symbols[i]);
        missingIndices.push(i);
      }
    });

    // Fetch missing from broker in batch
    if (missingSymbols.length > 0) {
      const broker = getBroker();
      const freshQuotes = await broker.getQuotes(missingSymbols);
      await recordFreshness("quotes");
      const quoteMap = new Map(freshQuotes.map((q) => [q.symbol, q]));

      for (const idx of missingIndices) {
        const sym = symbols[idx];
        const quote = quoteMap.get(sym);
        if (quote) {
          results[idx] = quote;
          await this.toCache(sym, quote, BATCH_TTL);
        }
      }
    }

    return results.filter(Boolean) as BrokerQuote[];
  }

  /** Invalidate cached quote */
  async invalidate(symbol: string): Promise<void> {
    await redis.del(`${CACHE_PREFIX}${symbol}`);
  }

  private async fromCache(symbol: string): Promise<BrokerQuote | null> {
    try {
      const raw = await redis.get(`${CACHE_PREFIX}${symbol}`);
      if (!raw) return null;
      return JSON.parse(raw) as BrokerQuote;
    } catch {
      return null;
    }
  }

  private async toCache(
    symbol: string,
    quote: BrokerQuote,
    ttl: number
  ): Promise<void> {
    try {
      await redis.set(
        `${CACHE_PREFIX}${symbol}`,
        JSON.stringify(quote),
        "EX",
        ttl
      );
    } catch {
      // Cache write failure is non-fatal
    }
  }
}

// Singleton
let _instance: QuoteService | null = null;
export function getQuoteService(): QuoteService {
  if (!_instance) _instance = new QuoteService();
  return _instance;
}
