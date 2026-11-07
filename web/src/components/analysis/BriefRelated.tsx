"use client";

import { motion } from "framer-motion";
import { TrendingUp } from "lucide-react";

interface RelatedTicker {
  symbol: string;
  companyName?: string;
  sector?: string;
  score?: number;
}

export type { RelatedTicker };

export function BriefRelated({
  currentSymbol,
  currentSector,
  candidates,
  onAnalyze,
}: {
  currentSymbol: string;
  currentSector?: string;
  candidates: RelatedTicker[];
  onAnalyze: (symbol: string) => void;
}) {
  const related = candidates
    .filter(c => c.symbol !== currentSymbol && (!currentSector || c.sector === currentSector))
    .slice(0, 4);

  if (related.length < 3) {
    const remaining = candidates
      .filter(c => c.symbol !== currentSymbol && !related.find(r => r.symbol === c.symbol))
      .slice(0, 4 - related.length);
    related.push(...remaining);
  }

  if (related.length === 0) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.2 }}
      className="analysis-related"
    >
      <div className="analysis-related__header">
        <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="analysis-related__title">People also analyzed</span>
      </div>
      <div className="analysis-related__grid">
        {related.map((ticker, i) => (
          <motion.button
            key={ticker.symbol}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, delay: 0.05 * i }}
            type="button"
            className="analysis-related__card"
            onClick={() => onAnalyze(ticker.symbol)}
          >
            <span className="analysis-related__card-symbol">{ticker.symbol}</span>
            {ticker.companyName && (
              <span className="analysis-related__card-name">{ticker.companyName}</span>
            )}
            {ticker.score != null && (
              <span className="analysis-related__card-score">{ticker.score}</span>
            )}
          </motion.button>
        ))}
      </div>
    </motion.section>
  );
}
