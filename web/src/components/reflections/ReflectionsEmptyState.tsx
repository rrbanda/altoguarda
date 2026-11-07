"use client";

import { Brain, TrendingUp, Lightbulb, Zap } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export function ReflectionsEmptyState() {
  return (
    <div className="reflections-desk">
      <div className="reflections-atmosphere" />
      <div
        style={{
          position: "relative",
          zIndex: 1,
          flex: 1,
          display: "flex",
          flexDirection: "column",
          gap: "1.5rem",
          overflow: "auto",
          padding: "1rem 0",
        }}
      >
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Trade Reflections</h1>
          <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
            Memory &amp; Learning
          </span>
        </div>

        <EmptyState
          icon={Brain}
          title="The learning loop awaits"
          description="After trades close, the system automatically reflects on each outcome — was the thesis correct? What alpha was generated? Each reflection produces a concrete lesson that improves future analysis."
          actionLabel="View Positions"
          actionHref="/positions"
          secondaryLabel="Run Analysis"
          secondaryHref="/analysis"
          mood="info"
        />

        <Card variant="glass" className="space-y-4">
          <h3 className="text-sm font-bold">
            How the Trade Learning Loop Works
          </h3>
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
              <div className="flex items-center gap-2">
                <div className="rounded-full bg-emerald-500/10 p-2">
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                </div>
                <h4 className="text-sm font-semibold">1. Trade Closes</h4>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Position closes via stop, target, or time stop. R-multiple and
                alpha vs SPY are computed automatically.
              </p>
            </div>
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
              <div className="flex items-center gap-2">
                <div className="rounded-full bg-accent/10 p-2">
                  <Brain className="h-4 w-4 text-accent" />
                </div>
                <h4 className="text-sm font-semibold">2. Agent Reflects</h4>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                The AI writes a 2-4 sentence reflection covering what worked,
                what didn&apos;t, and whether the thesis was confirmed.
              </p>
            </div>
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
              <div className="flex items-center gap-2">
                <div className="rounded-full bg-amber-500/10 p-2">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                </div>
                <h4 className="text-sm font-semibold">3. Lesson Extracted</h4>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Each reflection produces a concrete, reusable lesson — specific
                to the setup type, sector, or pattern.
              </p>
            </div>
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
              <div className="flex items-center gap-2">
                <div className="rounded-full bg-blue-500/10 p-2">
                  <Zap className="h-4 w-4 text-blue-500" />
                </div>
                <h4 className="text-sm font-semibold">4. Loop Closes</h4>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Lessons are injected into future analyses for the same or
                similar tickers, making each analysis smarter than the last.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
