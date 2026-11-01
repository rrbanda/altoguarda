"use client";

import { CheckCircle2, AlertTriangle, XCircle, Clock, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { TimeAgo } from "@/components/ui/TimeAgo";
import type { Briefing } from "@/types/trading";

const mockBriefing: Briefing = {
  id: "brief-2026-10-31-am",
  type: "MORNING",
  date: "2026-10-31",
  generatedAt: "2026-10-31T13:15:00Z",
  sections: [
    {
      title: "Market Regime",
      content:
        "RISK_ON. SPY +0.42%, VIX 13.2 (stable), breadth 64% above 200 SMA. Sector participation 8/11.",
      status: "OK",
    },
    {
      title: "Overnight Developments",
      content:
        "No earnings from held positions overnight. Asia markets mixed (Nikkei +0.3%, HSI -0.5%). EUR/USD stable.",
      status: "OK",
    },
    {
      title: "Open Positions",
      content:
        "3 positions active. AAPL +1.2R (trailing stop), MSFT -0.3R (initial stop), NVDA +0.5R (breakeven stop). All stops verified.",
      status: "OK",
    },
    {
      title: "Risk Status",
      content:
        "Heat 1.8% of 3.0% max. Daily P&L -0.19% of -2.0% limit. 3 of 6 max positions.",
      status: "OK",
    },
    {
      title: "Watchlist Alerts",
      content:
        "AEHR within 1.2% of buy zone ($28.75 pivot). ONON entering pullback zone at 21 EMA. Both setups remain valid.",
      status: "WARNING",
    },
    {
      title: "Economic Calendar",
      content:
        "10:00 ET: ISM Manufacturing PMI. No FOMC. Options expiry next Friday.",
      status: "OK",
    },
    {
      title: "Scan Preview",
      content:
        "12 candidates identified in pre-market scan. Top 3: AEHR (87), ONON (82), CELH (78).",
      status: "OK",
    },
    {
      title: "Action Items",
      content:
        "1. Review AEHR if it reaches $28.50 — evaluate for entry. 2. Monitor MSFT for bounce off 21 EMA. 3. Trail AAPL stop if new high above $201.",
      status: "OK",
    },
  ],
  actionItems: [
    "Review AEHR at $28.50",
    "Monitor MSFT bounce",
    "Trail AAPL stop above $201",
  ],
};

const statusIcon: Record<string, { icon: typeof CheckCircle2; color: string }> = {
  OK: { icon: CheckCircle2, color: "text-green-500" },
  WARNING: { icon: AlertTriangle, color: "text-amber-500" },
  CRITICAL: { icon: XCircle, color: "text-red-500" },
};

const briefingTypes = ["Morning", "EOD", "Weekly"] as const;

export default function BriefingsPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Briefings</h1>
        <div className="flex items-center gap-2 rounded-lg bg-muted p-1">
          <span className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            Today
          </span>
        </div>
      </div>

      {/* Briefing type tabs */}
      <div className="flex gap-1 rounded-lg bg-muted p-1">
        {briefingTypes.map((type) => (
          <button
            key={type}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
              type === "Morning"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {type}
          </button>
        ))}
      </div>

      {/* Briefing sections */}
      <div className="space-y-3">
        {mockBriefing.sections.map((section) => {
          const status = statusIcon[section.status ?? "OK"];
          const StatusIcon = status.icon;

          return (
            <Card key={section.title} className="p-4">
              <div className="flex items-start gap-3">
                <StatusIcon
                  className={cn("mt-0.5 h-4 w-4 shrink-0", status.color)}
                />
                <div>
                  <h3 className="text-sm font-semibold">{section.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                    {section.content}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Action Items checklist */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Action Items</h3>
        <ul className="space-y-2">
          {mockBriefing.actionItems.map((item, idx) => (
            <li key={idx} className="flex items-center gap-3">
              <div className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-border">
                <Square className="h-0 w-0" />
              </div>
              <span className="text-sm">{item}</span>
            </li>
          ))}
        </ul>
      </Card>

      {/* Generated timestamp */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock className="h-3 w-3" />
        <span>Generated</span>
        <TimeAgo timestamp={mockBriefing.generatedAt} />
      </div>
    </div>
  );
}
