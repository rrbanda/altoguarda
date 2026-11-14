"use client";

import { Shield } from "lucide-react";
import { SepaChecklist } from "./SepaChecklist";
import { CandidateCatalysts } from "./CandidateCatalysts";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

const STAGE_DISPLAY: Record<string, string> = {
  ACTIONABLE: "Triggered",
  ON_DECK: "Setup",
  WATCHLIST: "Watchlist",
  EXECUTED: "Active",
  REJECTED: "Passed",
};

interface Props {
  candidate: DiscoverCandidate;
}

export function AnalysisTab({ candidate: c }: Props) {
  const { data: rs } = useRegimeStrategy();
  const sepaData =
    c.sepaPassCount != null
      ? {
          criteria: c.sepaDetails
            ? JSON.parse(c.sepaDetails)
            : Array.from({ length: 8 }, (_, i) => ({
                id: i + 1,
                label: "Criterion",
                passes: i < c.sepaPassCount!,
                actual: "",
                threshold: "",
              })),
          passCount: c.sepaPassCount,
          totalCount: 8,
        }
      : null;

  let stageHistory: Array<{ date: string; from: string | null; to: string; note?: string }> = [];
  if (c.stageHistory) {
    try { stageHistory = JSON.parse(c.stageHistory); } catch { /* ignore */ }
  }

  return (
    <div className="space-y-5 p-4">
      {sepaData && (
        <SepaChecklist
          criteria={sepaData.criteria}
          passCount={sepaData.passCount}
          totalCount={sepaData.totalCount}
          templateLabel={rs?.templateLabel}
        />
      )}

      <CandidateCatalysts symbol={c.symbol} earningsDays={c.earningsDays} />

      {stageHistory.length > 0 && (
        <div className="rounded-xl border border-border p-4">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Stage history
          </p>
          <ul className="space-y-1.5">
            {[...stageHistory].reverse().slice(0, 8).map((h, i) => (
              <li key={`${h.date}-${i}`} className="text-[11px] text-muted-foreground">
                <span className="tabular-nums text-foreground/80">
                  {new Date(h.date).toLocaleString()}
                </span>
                {" — "}
                {STAGE_DISPLAY[h.from ?? ""] ?? h.from ?? "new"} → {STAGE_DISPLAY[h.to] ?? h.to}
                {h.note ? ` (${h.note})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {c.riskNote && (
        <div className="rounded-xl border border-regime-cautious/30 bg-regime-cautious/[0.04] p-4">
          <div className="mb-1 flex items-center gap-1.5">
            <Shield className="h-3 w-3 text-regime-cautious" />
            <span className="text-[10px] font-semibold uppercase text-regime-cautious">
              Risk / lessons
            </span>
          </div>
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-regime-cautious/90">
            {c.riskNote}
          </p>
        </div>
      )}
    </div>
  );
}
