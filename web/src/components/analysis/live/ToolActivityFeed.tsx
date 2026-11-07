"use client";

import { useEffect, useRef } from "react";
import { Check, Loader2 } from "lucide-react";
import { TOOL_DISPLAY_NAMES } from "../phases";
import type { ToolEvent } from "@/lib/hooks/use-analysis-stream";

function formatToolName(raw: string): string {
  return TOOL_DISPLAY_NAMES[raw] ?? raw.replace(/_/g, " ");
}

function formatDuration(sec: number): string {
  if (sec < 1) return "<1s";
  return `${sec.toFixed(1)}s`;
}

export function ToolActivityFeed({ tools }: { tools: ToolEvent[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isManualScroll = useRef(false);

  useEffect(() => {
    if (!isManualScroll.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [tools.length]);

  function handleScroll() {
    const el = containerRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    isManualScroll.current = !isAtBottom;
  }

  if (tools.length === 0) {
    return (
      <div className="war-room-tool-feed war-room-tool-feed--empty">
        <p className="text-xs text-muted-foreground/60">Waiting for tool calls…</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="war-room-tool-feed"
      onScroll={handleScroll}
    >
      {tools.map((tool, i) => (
        <div
          key={`${tool.name}-${tool.startedAt}-${i}`}
          className={`war-room-tool-feed__entry ${tool.status === "running" ? "war-room-tool-feed__entry--active" : ""}`}
        >
          <span className="war-room-tool-feed__status">
            {tool.status === "running" ? (
              <Loader2 className="h-3 w-3 animate-spin text-gain" />
            ) : (
              <Check className="h-3 w-3 text-muted-foreground" />
            )}
          </span>
          <span className="war-room-tool-feed__name">
            {formatToolName(tool.name)}
          </span>
          {tool.status === "complete" && tool.duration != null && (
            <span className="war-room-tool-feed__duration">
              {formatDuration(tool.duration)}
            </span>
          )}
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
