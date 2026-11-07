"use client";

import { useEffect, useRef } from "react";
import type { PhaseKey } from "../phases";

export function EarlyFindings({
  phaseWritingBuffers,
  currentPhase,
  currentWriting,
}: {
  phaseWritingBuffers: Partial<Record<PhaseKey, string>>;
  currentPhase: PhaseKey | null;
  currentWriting: string | null;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentWriting]);

  const buffer = currentPhase ? phaseWritingBuffers[currentPhase] : null;
  const displayText = buffer ?? currentWriting;

  if (!displayText) {
    return null;
  }

  const trimmed = displayText.length > 2000
    ? "…" + displayText.slice(-2000)
    : displayText;

  return (
    <div className="war-room-findings">
      <div className="war-room-findings__header">
        <span className="war-room-findings__label">Findings</span>
      </div>
      <div className="war-room-findings__content">
        <p className="war-room-findings__text">
          {trimmed}
          <span className="war-room-findings__cursor" />
        </p>
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
