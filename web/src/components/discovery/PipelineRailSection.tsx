"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { PipelineRailRow } from "./PipelineRailRow";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";

interface Props {
  stage: "ACTIONABLE" | "ON_DECK" | "WATCHLIST";
  title: string;
  candidates: DiscoverCandidate[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  defaultExpanded?: boolean;
  preferredSetups?: string[];
}

const STAGE_CLASS: Record<string, string> = {
  ACTIONABLE: "rail-section--actionable",
  ON_DECK: "rail-section--on-deck",
  WATCHLIST: "rail-section--qualified",
};

export function PipelineRailSection({
  stage,
  title,
  candidates,
  selectedId,
  onSelect,
  defaultExpanded = true,
  preferredSetups,
}: Props) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div className={cn("rail-section", STAGE_CLASS[stage])}>
      <div
        className="rail-section__header"
        onClick={() => setExpanded(!expanded)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setExpanded(!expanded); }}
      >
        <ChevronDown
          className={cn("rail-section__chevron", !expanded && "rail-section__chevron--collapsed")}
        />
        <span className="rail-section__title">{title}</span>
        <span className="rail-section__count">{candidates.length}</span>
      </div>

      <div className={cn("rail-section__body", !expanded && "rail-section__body--collapsed")}>
        <div>
          {candidates.length === 0 && expanded && (
            <p className="px-3 py-4 text-center text-[10px] text-muted-foreground/60">
              {stage === "ACTIONABLE" ? "Nothing ready" :
               stage === "ON_DECK" ? "Nothing forming" :
               "Run a scan to fill"}
            </p>
          )}
          {candidates.map((c) => (
            <PipelineRailRow
              key={c.id}
              candidate={c}
              isSelected={selectedId === c.id}
              onClick={() => onSelect(c.id)}
              preferredSetups={preferredSetups}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
