/**
 * Parse Discover trade-plan price strings (AR-F03 / AN-P6).
 * Examples: "$352", "$420", "$375-$380", "1,234.50"
 */

/** Extract positive finite prices from free-form plan text (commas stripped). */
function extractPrices(text: string): number[] {
  if (!text?.trim()) return [];
  const cleaned = text.replace(/,/g, "");
  const out: number[] = [];
  const re = /(\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const n = parseFloat(m[1]);
    if (Number.isFinite(n) && n > 0) out.push(n);
  }
  return out;
}

/** First numeric price in the string, or null if none. */
export function parsePlanPrice(text: string): number | null {
  const prices = extractPrices(text);
  return prices.length > 0 ? prices[0] : null;
}

/**
 * Entry zone mid: midpoint of the first two bounds when a range is present
 * (e.g. "$375-$380" → 377.5); otherwise the single price.
 */
export function parsePlanEntryMid(text: string): number | null {
  const prices = extractPrices(text);
  if (prices.length === 0) return null;
  if (prices.length === 1) return prices[0];
  return (prices[0] + prices[1]) / 2;
}
