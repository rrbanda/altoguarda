"use client";

import { useState, useEffect, useRef } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ThinkingEntry } from "@/lib/hooks/use-analysis-stream";
import { trimEphemeralLine } from "../phases";

export function ThinkingStream({
  thinkingLog,
  currentThinking,
}: {
  thinkingLog: ThinkingEntry[];
  currentThinking: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thinkingLog.length, currentThinking]);

  const recentEntries = expanded ? thinkingLog.slice(-30) : thinkingLog.slice(-3);

  if (thinkingLog.length === 0 && !currentThinking) {
    return null;
  }

  return (
    <div className="war-room-thinking">
      <div className="war-room-thinking__header">
        <span className="war-room-thinking__label">Reasoning</span>
        {thinkingLog.length > 3 && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="war-room-thinking__toggle"
          >
            {expanded ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
            <span>{expanded ? "Collapse" : `${thinkingLog.length} entries`}</span>
          </button>
        )}
      </div>
      <div className={`war-room-thinking__scroll ${expanded ? "war-room-thinking__scroll--expanded" : ""}`}>
        {recentEntries.map((entry, i) => (
          <p key={`${entry.timestamp}-${i}`} className="war-room-thinking__line">
            {trimEphemeralLine(entry.text, 500)}
          </p>
        ))}
        {currentThinking && (
          <p className="war-room-thinking__line war-room-thinking__line--current">
            {trimEphemeralLine(currentThinking, 500)}
            <span className="war-room-thinking__cursor" />
          </p>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
