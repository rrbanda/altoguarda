"use client";

import Link from "next/link";
import { AnalysisCommandBar } from "./AnalysisCommandBar";
import type { AnalysisEntry } from "./phases";

export function BriefEmpty({
  proposals,
  runningSymbol,
  onTrigger,
  onCancel,
}: {
  proposals: AnalysisEntry[];
  runningSymbol: string | null;
  onTrigger: (symbol: string) => void;
  onCancel?: () => void;
}) {
  return (
    <div className="analysis-empty-hero">
      <div className="analysis-empty-hero__inner">
        <p className="analysis-empty-hero__eyebrow">Decision brief</p>
        <h2 className="analysis-empty-hero__headline">
          One name.
          <br />
          A clear call.
        </h2>
        <p className="analysis-empty-hero__support">
          Enter a ticker for a multi-perspective brief, or open{" "}
          <Link
            href="/discover"
            className="font-semibold text-foreground underline-offset-4 hover:underline"
          >
            Discover
          </Link>{" "}
          and use Deep Analyze with plan context.
        </p>
        <div className="analysis-empty-hero__command">
          <AnalysisCommandBar
            proposals={proposals}
            runningSymbol={runningSymbol}
            onTrigger={onTrigger}
            onCancel={onCancel}
            size="lg"
            autoFocus
            showRecents
          />
        </div>
        <p className="analysis-empty-hero__footer">
          AI proposes conviction. You approve every order.
        </p>
      </div>
    </div>
  );
}
