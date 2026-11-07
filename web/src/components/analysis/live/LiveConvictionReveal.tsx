"use client";

import { useState, useEffect } from "react";
import type { AnalysisCompleteMeta } from "@/lib/hooks/use-analysis-stream";
import { RATING_COLORS } from "@/lib/chart/colors";

const RATING_LABELS: Record<string, string> = {
  STRONG_BUY: "STRONG BUY",
  BUY: "BUY",
  HOLD: "HOLD",
  UNDERWEIGHT: "UNDERWEIGHT",
  SELL: "SELL",
  REVIEW: "REVIEW",
};

export function LiveConvictionReveal({
  symbol,
  meta,
  onFinished,
}: {
  symbol: string;
  meta: AnalysisCompleteMeta;
  onFinished: () => void;
}) {
  const [stage, setStage] = useState<"dim" | "reveal" | "subtitle" | "done">("dim");

  const rating = meta.convictionRating ?? "REVIEW";
  const color = RATING_COLORS[rating] ?? RATING_COLORS.REVIEW;
  const label = RATING_LABELS[rating] ?? rating;

  useEffect(() => {
    const t1 = setTimeout(() => setStage("reveal"), 400);
    const t2 = setTimeout(() => setStage("subtitle"), 1000);
    const t3 = setTimeout(() => {
      setStage("done");
      onFinished();
    }, 2500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onFinished]);

  return (
    <div className={`war-room-reveal ${stage !== "dim" ? "war-room-reveal--active" : ""}`}>
      <div className="war-room-reveal__backdrop" />
      <div className="war-room-reveal__center">
        {(stage === "reveal" || stage === "subtitle" || stage === "done") && (
          <div
            className="war-room-reveal__rating"
            style={{ color, borderColor: color }}
          >
            {label}
          </div>
        )}
        {(stage === "subtitle" || stage === "done") && (
          <p className="war-room-reveal__subtitle">
            {label} on {symbol}
          </p>
        )}
      </div>
    </div>
  );
}
