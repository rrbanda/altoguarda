"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { AnalysisCommandBar, type DiscoverPick } from "./AnalysisCommandBar";
import type { AnalysisEntry } from "./phases";

export function BriefEmpty({
  proposals,
  runningSymbol,
  onTrigger,
  onQueueMultiple,
  onCancel,
  discoverPicks,
  pipelineOnly = false,
  strategyName,
}: {
  proposals: AnalysisEntry[];
  runningSymbol: string | null;
  onTrigger: (symbol: string) => void;
  onQueueMultiple?: (symbols: string[]) => void;
  onCancel?: () => void;
  discoverPicks?: DiscoverPick[];
  pipelineOnly?: boolean;
  strategyName?: string;
}) {
  return (
    <div className="analysis-empty-hero">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="analysis-empty-hero__inner"
      >
        <p className="analysis-empty-hero__eyebrow">Decision brief</p>
        <h2 className="analysis-empty-hero__headline">
          One name, or many.
          <br />
          A clear call.
        </h2>
        <p className="analysis-empty-hero__support">
          {discoverPicks && discoverPicks.length > 0
            ? "Click a pipeline candidate below to start, or enter a ticker manually."
            : <>
                Run a{" "}
                <Link
                  href="/discover"
                  className="font-semibold text-foreground underline-offset-4 hover:underline"
                >
                  Discover scan
                </Link>{" "}
                to find candidates, or enter a ticker manually.
              </>
          }
        </p>
        <div className="analysis-empty-hero__command">
          <AnalysisCommandBar
            proposals={proposals}
            runningSymbol={runningSymbol}
            onTrigger={onTrigger}
            onQueueMultiple={onQueueMultiple}
            onCancel={onCancel}
            size="lg"
            autoFocus
            showRecents
            discoverPicks={discoverPicks}
            pipelineOnly={pipelineOnly}
            strategyName={strategyName}
          />
        </div>
        <p className="analysis-empty-hero__footer">
          AI proposes conviction. You approve every order.
        </p>
      </motion.div>
    </div>
  );
}
