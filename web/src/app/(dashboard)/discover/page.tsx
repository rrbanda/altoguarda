"use client";

import { useState, useEffect } from "react";
import { Search, Plus, ArrowUpDown, Radar } from "lucide-react";
import { cn, formatCurrency, formatPct, formatNumber } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import type { ScanCandidate } from "@/types/trading";

const mockCandidates: ScanCandidate[] = [
  { rank: 1, symbol: "AEHR", companyName: "Aehr Test Systems", score: 87, setupType: "VCP", multiScan: true, currentPrice: 28.4, distanceToBuyPoint: 1.2, rewardToRisk: 2.18, volumeSignal: "ACCUMULATION", sector: "Technology", earningsDays: 45, rsRating: 87 },
  { rank: 2, symbol: "ONON", companyName: "On Holding AG", score: 82, setupType: "PULLBACK", multiScan: false, currentPrice: 52.3, distanceToBuyPoint: 0.4, rewardToRisk: 2.04, volumeSignal: "NEUTRAL", sector: "Consumer Discretionary", earningsDays: 30, rsRating: 82 },
  { rank: 3, symbol: "CELH", companyName: "Celsius Holdings", score: 78, setupType: "VCP", multiScan: false, currentPrice: 68.5, distanceToBuyPoint: 3.5, rewardToRisk: 1.95, volumeSignal: "ACCUMULATION", sector: "Consumer Staples", rsRating: 78 },
  { rank: 4, symbol: "SMCI", companyName: "Super Micro Computer", score: 75, setupType: "BREAKOUT", multiScan: true, currentPrice: 42.8, distanceToBuyPoint: 2.1, rewardToRisk: 1.82, volumeSignal: "ACCUMULATION", sector: "Technology", earningsDays: 15, rsRating: 75 },
  { rank: 5, symbol: "PLTR", companyName: "Palantir Technologies", score: 72, setupType: "PULLBACK", multiScan: false, currentPrice: 45.2, distanceToBuyPoint: 1.8, rewardToRisk: 1.75, volumeSignal: "NEUTRAL", sector: "Technology", rsRating: 72 },
  { rank: 6, symbol: "CRWD", companyName: "CrowdStrike Holdings", score: 70, setupType: "VCP", multiScan: false, currentPrice: 356.0, distanceToBuyPoint: 4.2, rewardToRisk: 1.68, volumeSignal: "NEUTRAL", sector: "Technology", earningsDays: 60, rsRating: 70 },
];

const SCAN_TIMESTAMP = "2026-10-31T21:50:00Z";

function setupBadgeColor(setup: string): string {
  switch (setup) {
    case "VCP": return "bg-accent/10 text-accent";
    case "PULLBACK": return "bg-regime-moderate/10 text-regime-moderate";
    case "BREAKOUT": return "bg-profit/10 text-profit";
    case "PEAD": return "bg-regime-cautious/10 text-regime-cautious";
    default: return "bg-muted text-muted-foreground";
  }
}

function volumeBadgeColor(signal: string): string {
  switch (signal) {
    case "ACCUMULATION": return "bg-profit/10 text-profit";
    case "DISTRIBUTION": return "bg-loss/10 text-loss";
    default: return "bg-muted text-muted-foreground";
  }
}

const columns = [
  { label: "#", key: "rank" },
  { label: "Symbol", key: "symbol" },
  { label: "Score", key: "score" },
  { label: "Setup", key: "setupType" },
  { label: "Price", key: "currentPrice" },
  { label: "Dist. to Buy", key: "distanceToBuyPoint" },
  { label: "R:R", key: "rewardToRisk" },
  { label: "Volume", key: "volumeSignal" },
  { label: "RS", key: "rsRating" },
  { label: "Sector", key: "sector" },
  { label: "Earnings", key: "earningsDays" },
  { label: "Actions", key: "actions" },
];

export default function DiscoverPage() {
  const [scanAge, setScanAge] = useState("");

  useEffect(() => {
    function update() {
      const diff = Math.floor((Date.now() - new Date(SCAN_TIMESTAMP).getTime()) / 1000);
      if (diff < 60) setScanAge(`${diff}s ago`);
      else if (diff < 3600) setScanAge(`${Math.floor(diff / 60)}m ago`);
      else setScanAge(`${Math.floor(diff / 3600)}h ago`);
    }
    update();
    const id = setInterval(update, 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Discovery</h1>
        <p className="text-sm text-muted-foreground">Market scan results</p>
      </div>

      {/* Regime banner */}
      <Card className="flex flex-wrap items-center gap-4 p-4">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-profit/10 px-3 py-1 text-sm font-bold text-profit">
          <Radar className="h-3.5 w-3.5" />
          RISK_ON
        </span>
        <span className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{mockCandidates.length} candidates</span> found
        </span>
        <span className="text-sm text-muted-foreground">
          Last scan: <span className="tabular-nums">{scanAge}</span>
        </span>
      </Card>

      {/* Sortable table */}
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted-foreground"
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      {col.key !== "actions" && (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mockCandidates.map((c) => {
                const nearBuy = c.distanceToBuyPoint < 2;
                return (
                  <tr
                    key={c.symbol}
                    className={cn(
                      "border-b border-border transition-colors hover:bg-muted/30",
                      nearBuy && "bg-profit/[0.04]"
                    )}
                  >
                    {/* Rank */}
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">{c.rank}</td>

                    {/* Symbol + company */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{c.symbol}</span>
                        {c.multiScan && (
                          <span className="rounded bg-accent/10 px-1 py-0.5 text-[10px] font-bold text-accent">
                            MULTI
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">{c.companyName}</div>
                    </td>

                    {/* Score bar */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              c.score >= 80 ? "bg-profit" : c.score >= 60 ? "bg-regime-moderate" : "bg-loss"
                            )}
                            style={{ width: `${c.score}%` }}
                          />
                        </div>
                        <span className="tabular-nums font-medium">{c.score}</span>
                      </div>
                    </td>

                    {/* Setup type */}
                    <td className="px-4 py-3">
                      <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", setupBadgeColor(c.setupType))}>
                        {c.setupType}
                      </span>
                    </td>

                    {/* Price */}
                    <td className="px-4 py-3 tabular-nums">{formatCurrency(c.currentPrice)}</td>

                    {/* Distance to buy */}
                    <td className="px-4 py-3">
                      <span className={cn(
                        "tabular-nums font-medium",
                        c.distanceToBuyPoint < 2 ? "text-profit" : c.distanceToBuyPoint < 5 ? "text-regime-moderate" : "text-muted-foreground"
                      )}>
                        {c.distanceToBuyPoint.toFixed(1)}%
                      </span>
                    </td>

                    {/* R:R */}
                    <td className="px-4 py-3 tabular-nums font-medium">{c.rewardToRisk.toFixed(2)}</td>

                    {/* Volume signal */}
                    <td className="px-4 py-3">
                      <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", volumeBadgeColor(c.volumeSignal))}>
                        {c.volumeSignal}
                      </span>
                    </td>

                    {/* RS rating */}
                    <td className="px-4 py-3 tabular-nums">{c.rsRating}</td>

                    {/* Sector */}
                    <td className="px-4 py-3 text-xs text-muted-foreground">{c.sector}</td>

                    {/* Earnings */}
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {c.earningsDays != null ? `${c.earningsDays}d` : "–"}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button className="rounded-md border border-accent/50 px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent/10">
                          <Search className="mr-1 inline-block h-3 w-3" />
                          Evaluate
                        </button>
                        <button className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted">
                          <Plus className="mr-1 inline-block h-3 w-3" />
                          Watchlist
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
