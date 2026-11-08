import { NextResponse } from "next/server";
import { getTemplateById } from "@/lib/strategy-templates";
import { getCurrentRegime } from "@/lib/services/regime-classifier";
import { getBroker } from "@/lib/broker";
import type { MarketMover, MostActiveStock } from "@/lib/broker/types";

function hermesApiUrl() {
  return process.env.HERMES_API_URL ?? "";
}
function hermesApiKey() {
  return process.env.HERMES_API_KEY ?? "";
}
function hermesModel() {
  return process.env.HERMES_MODEL ?? "altoguarda-paper";
}

const SUGGEST_TIMEOUT_MS = 8_000;

const SYSTEM_PROMPT = `You are the Altoguarda universe curator. Given a trading strategy and current market conditions, suggest liquid US stocks that fit the strategy's approach.

Rules:
- Only suggest stocks with average daily volume > 500K shares
- Favor stocks in the $10-$500 price range for swing trading
- Consider the current market regime when selecting candidates
- For MOMENTUM_BREAKOUT: favor stocks with recent volume surges, tight consolidation patterns, and strong relative strength
- For TREND_PULLBACK: favor stocks in established uptrends pulling back to key moving averages (21 EMA, 50 SMA)
- For CONSERVATIVE_RS: favor stocks with RS rating > 85, steady institutional accumulation, near 52-week highs
- For CUSTOM: mix of liquid large-caps across diverse sectors
- Do not suggest leveraged ETFs, inverse ETFs, or penny stocks
- Diversify across at least 3 sectors`;

interface SuggestedSymbol {
  symbol: string;
  rationale: string;
}

function buildUserPrompt(
  template: ReturnType<typeof getTemplateById>,
  regime: { regime: string; vixLevel?: number; spyChange?: number },
  gainers: MarketMover[],
  mostActive: MostActiveStock[],
): string {
  const lines: string[] = [
    `Strategy: ${template.name} (${template.id})`,
    `Preferred setups: ${template.preferredSetups.join(", ")}`,
    `Scan approach: ${template.scanApproach}`,
    "",
    `Current regime: ${regime.regime}${regime.vixLevel != null ? ` (VIX: ${regime.vixLevel})` : ""}${regime.spyChange != null ? ` (SPY: ${regime.spyChange > 0 ? "+" : ""}${regime.spyChange.toFixed(2)}%)` : ""}`,
    `Regime guidance: ${template.regimeGuidance[regime.regime as keyof typeof template.regimeGuidance] ?? "Standard positioning."}`,
  ];

  if (gainers.length > 0) {
    lines.push(
      "",
      "Today's market movers (gainers):",
      ...gainers.slice(0, 15).map(
        (g) => `  ${g.symbol}: $${g.price.toFixed(2)} (+${g.percent_change.toFixed(1)}%)`,
      ),
    );
  }

  if (mostActive.length > 0) {
    lines.push(
      "",
      "Today's most active by volume:",
      ...mostActive.slice(0, 10).map(
        (a) => `  ${a.symbol}: ${(a.volume / 1_000_000).toFixed(1)}M shares`,
      ),
    );
  }

  lines.push(
    "",
    "Suggest 10-15 liquid US stocks that are strong candidates for this strategy in the current market conditions.",
    "Return ONLY a JSON array with no markdown fences:",
    '[{"symbol": "AAPL", "rationale": "One sentence why this fits the strategy"}]',
  );

  return lines.join("\n");
}

function templateFallback(
  strategyId: string,
  regime: string,
): { symbols: SuggestedSymbol[]; source: "template"; regime: string; strategy: string } {
  const template = getTemplateById(strategyId);
  return {
    symbols: template.suggestedSymbols.map((s) => ({
      symbol: s,
      rationale: `Default ${template.name} candidate`,
    })),
    source: "template",
    regime,
    strategy: strategyId,
  };
}

function parseSymbolsFromResponse(text: string): SuggestedSymbol[] | null {
  const cleaned = text
    .replace(/```json?\s*/g, "")
    .replace(/```/g, "")
    .trim();

  const startIdx = cleaned.indexOf("[");
  const endIdx = cleaned.lastIndexOf("]");
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null;

  try {
    const arr = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
    if (!Array.isArray(arr) || arr.length === 0) return null;

    const valid = arr
      .filter(
        (item: unknown): item is { symbol: string; rationale: string } =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as Record<string, unknown>).symbol === "string" &&
          typeof (item as Record<string, unknown>).rationale === "string",
      )
      .map((item) => ({
        symbol: item.symbol.toUpperCase().trim(),
        rationale: item.rationale.slice(0, 200),
      }))
      .filter((item) => /^[A-Z]{1,5}$/.test(item.symbol));

    return valid.length >= 3 ? valid : null;
  } catch {
    return null;
  }
}

async function gatherMarketContext(): Promise<{
  regime: { regime: string; vixLevel?: number; spyChange?: number };
  gainers: MarketMover[];
  mostActive: MostActiveStock[];
}> {
  const defaults = {
    regime: { regime: "MODERATE" as const, vixLevel: undefined, spyChange: undefined },
    gainers: [] as MarketMover[],
    mostActive: [] as MostActiveStock[],
  };

  let broker: ReturnType<typeof getBroker> | null = null;
  try {
    broker = getBroker();
  } catch {
    // Broker not configured — continue with regime only
  }

  const promises: [
    Promise<{ regime: string; vixLevel?: number; spyChange?: number }>,
    Promise<{ gainers: MarketMover[]; losers: MarketMover[] } | undefined>,
    Promise<MostActiveStock[] | undefined>,
  ] = [
    getCurrentRegime().catch(() => defaults.regime),
    broker?.getMarketMovers?.("stocks")?.catch(() => undefined) ?? Promise.resolve(undefined),
    broker?.getMostActiveStocks?.("volume", 25)?.catch(() => undefined) ?? Promise.resolve(undefined),
  ];

  const [regime, movers, active] = await Promise.all(promises);

  return {
    regime,
    gainers: movers?.gainers ?? [],
    mostActive: active ?? [],
  };
}

const CONTEXT_TIMEOUT_MS = 5_000;

export async function POST(request: Request) {
  let body: { strategy?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  const strategyId = body.strategy ?? "MOMENTUM_BREAKOUT";
  const template = getTemplateById(strategyId);

  const url = hermesApiUrl();
  const key = hermesApiKey();
  if (!url || !key) {
    return NextResponse.json(templateFallback(strategyId, "MODERATE"));
  }

  const contextPromise = gatherMarketContext();
  const timeoutPromise = new Promise<null>((resolve) =>
    setTimeout(() => resolve(null), CONTEXT_TIMEOUT_MS),
  );
  const contextOrTimeout = await Promise.race([contextPromise, timeoutPromise]);

  const regime = contextOrTimeout?.regime ?? { regime: "MODERATE" as const };
  const gainers = contextOrTimeout?.gainers ?? [];
  const mostActive = contextOrTimeout?.mostActive ?? [];

  const userPrompt = buildUserPrompt(template, regime, gainers, mostActive);

  try {
    const resp = await fetch(`${url}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: hermesModel(),
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        stream: false,
      }),
      signal: AbortSignal.timeout(SUGGEST_TIMEOUT_MS),
    });

    if (!resp.ok) {
      console.error(
        `[universe/suggest] Hermes error: ${resp.status} ${(await resp.text().catch(() => "")).slice(0, 200)}`,
      );
      return NextResponse.json(templateFallback(strategyId, regime.regime));
    }

    const data = await resp.json();
    const content =
      data?.choices?.[0]?.message?.content ??
      data?.message?.content ??
      "";

    const symbols = parseSymbolsFromResponse(content);
    if (!symbols) {
      console.warn(
        `[universe/suggest] Could not parse Hermes response, falling back to template`,
      );
      return NextResponse.json(templateFallback(strategyId, regime.regime));
    }

    return NextResponse.json({
      symbols,
      source: "agent",
      regime: regime.regime,
      strategy: strategyId,
    });
  } catch (err) {
    console.error(
      `[universe/suggest] Hermes call failed:`,
      err instanceof Error ? err.message : err,
    );
    return NextResponse.json(templateFallback(strategyId, regime.regime));
  }
}
