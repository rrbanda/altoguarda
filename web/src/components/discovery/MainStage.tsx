"use client";

import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";
import { MainStageDetail } from "./MainStageDetail";
import { MainStageSpotlight } from "./MainStageSpotlight";

interface Props {
  candidate: DiscoverCandidate | null;
  onPromote?: (id?: number) => void;
  onDemote?: () => void;
  onReject?: () => void;
  onMutate?: () => void;
  onSelect: (id: number) => void;
}

export function MainStage({
  candidate,
  onPromote,
  onDemote,
  onReject,
  onMutate,
  onSelect,
}: Props) {
  if (candidate) {
    return (
      <div className="discover-desk__stage">
        <MainStageDetail
          candidate={candidate}
          onPromote={onPromote ? () => onPromote() : undefined}
          onDemote={onDemote}
          onReject={onReject}
          onMutate={onMutate}
        />
      </div>
    );
  }

  return (
    <div className="discover-desk__stage">
      <MainStageSpotlight
        onPromote={(id) => onPromote?.(id)}
        onSelect={onSelect}
      />
    </div>
  );
}
