"use client";

import { useEffect, useRef, useMemo } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import type { PhaseKey } from "../phases";

const BULL_KEYWORDS = /\bbull\b|upside|strength|catalyst|growth|outperform|positive/i;
const BEAR_KEYWORDS = /\bbear\b|downside|weakness|risk|headwind|concern|negative|overvalued/i;

function classifySide(text: string): "bull" | "bear" | "synthesis" {
  const hasBull = BULL_KEYWORDS.test(text);
  const hasBear = BEAR_KEYWORDS.test(text);
  if (hasBull && !hasBear) return "bull";
  if (hasBear && !hasBull) return "bear";
  if (text.length > 200) return "synthesis";
  return hasBull ? "bull" : "bear";
}

export function LiveDebateTheater({
  writingBuffer,
  currentWriting,
}: {
  writingBuffer: string | undefined;
  currentWriting: string | null;
}) {
  const bullRef = useRef<HTMLDivElement>(null);
  const bearRef = useRef<HTMLDivElement>(null);

  const text = writingBuffer ?? currentWriting ?? "";

  const segments = useMemo(() => {
    if (!text) return { bull: [], bear: [], synthesis: [] };
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim());
    const result: { bull: string[]; bear: string[]; synthesis: string[] } = {
      bull: [], bear: [], synthesis: [],
    };
    for (const p of paragraphs) {
      result[classifySide(p)].push(p.trim());
    }
    return result;
  }, [text]);

  useEffect(() => {
    bullRef.current?.scrollTo({ top: bullRef.current.scrollHeight, behavior: "smooth" });
    bearRef.current?.scrollTo({ top: bearRef.current.scrollHeight, behavior: "smooth" });
  }, [segments]);

  return (
    <div className="war-room-debate">
      <div className="war-room-debate__columns">
        <div className="war-room-debate__column war-room-debate__column--bull">
          <div className="war-room-debate__column-header">
            <TrendingUp className="h-4 w-4 text-gain" />
            <span className="font-semibold text-gain">Bull Case</span>
          </div>
          <div ref={bullRef} className="war-room-debate__column-content">
            {segments.bull.length === 0 ? (
              <p className="text-xs text-muted-foreground/50">Waiting…</p>
            ) : (
              segments.bull.map((text, i) => (
                <p key={i} className="war-room-debate__argument">{text}</p>
              ))
            )}
          </div>
        </div>

        <div className="war-room-debate__divider" />

        <div className="war-room-debate__column war-room-debate__column--bear">
          <div className="war-room-debate__column-header">
            <TrendingDown className="h-4 w-4 text-loss" />
            <span className="font-semibold text-loss">Bear Case</span>
          </div>
          <div ref={bearRef} className="war-room-debate__column-content">
            {segments.bear.length === 0 ? (
              <p className="text-xs text-muted-foreground/50">Waiting…</p>
            ) : (
              segments.bear.map((text, i) => (
                <p key={i} className="war-room-debate__argument">{text}</p>
              ))
            )}
          </div>
        </div>
      </div>

      {segments.synthesis.length > 0 && (
        <div className="war-room-debate__synthesis">
          <span className="war-room-debate__synthesis-label">Synthesis</span>
          {segments.synthesis.map((text, i) => (
            <p key={i} className="war-room-debate__synthesis-text">{text}</p>
          ))}
        </div>
      )}
    </div>
  );
}
