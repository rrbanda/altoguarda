"use client";

import { useMemo } from "react";
import { Shield, Flame, Scale } from "lucide-react";

const AGGRESSIVE_KW = /aggressive|high.risk|maximum|upside.potential|full.position/i;
const CONSERVATIVE_KW = /conservative|low.risk|cautious|reduce|half.position|minimal/i;

function classifyRiskColumn(text: string): "aggressive" | "conservative" | "neutral" {
  const hasAgg = AGGRESSIVE_KW.test(text);
  const hasCon = CONSERVATIVE_KW.test(text);
  if (hasAgg && !hasCon) return "aggressive";
  if (hasCon && !hasAgg) return "conservative";
  return "neutral";
}

export function LiveRiskConsole({
  writingBuffer,
  currentWriting,
}: {
  writingBuffer: string | undefined;
  currentWriting: string | null;
}) {
  const text = writingBuffer ?? currentWriting ?? "";

  const columns = useMemo(() => {
    if (!text) return { aggressive: [], conservative: [], neutral: [] };
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim());
    const result: Record<string, string[]> = {
      aggressive: [], conservative: [], neutral: [],
    };
    for (const p of paragraphs) {
      result[classifyRiskColumn(p)].push(p.trim());
    }
    return result;
  }, [text]);

  const riskProfiles = [
    { key: "aggressive", label: "Aggressive", icon: Flame, accentColor: "#f97316" },
    { key: "conservative", label: "Conservative", icon: Shield, accentColor: "#3b82f6" },
    { key: "neutral", label: "Neutral", icon: Scale, accentColor: "#6b7280" },
  ] as const;

  return (
    <div className="war-room-risk">
      <div className="war-room-risk__grid">
        {riskProfiles.map(({ key, label, icon: Icon, accentColor }) => (
          <div key={key} className="war-room-risk__column">
            <div className="war-room-risk__column-header">
              <Icon className="h-4 w-4" style={{ color: accentColor }} />
              <span className="font-semibold text-sm" style={{ color: accentColor }}>
                {label}
              </span>
            </div>
            <div className="war-room-risk__column-content">
              {columns[key].length === 0 ? (
                <p className="text-xs text-muted-foreground/50">Waiting…</p>
              ) : (
                columns[key].map((text, i) => (
                  <p key={i} className="war-room-risk__point">{text}</p>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
