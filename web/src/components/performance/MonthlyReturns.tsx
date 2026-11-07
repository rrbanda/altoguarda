"use client";

import { ChartCard } from "@/components/ui/ChartCard";
import { cn } from "@/lib/utils";

interface MonthlyReturnsProps {
  data: Record<string, number>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatR(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}R`;
}

function cellColor(value: number | null): string {
  if (value === null) return "bg-muted/20";
  if (value >= 5) return "bg-profit/60 text-white";
  if (value >= 2) return "bg-profit/40";
  if (value >= 0) return "bg-profit/20";
  if (value >= -2) return "bg-loss/20";
  if (value >= -5) return "bg-loss/40";
  return "bg-loss/60 text-white";
}

export function MonthlyReturns({ data }: MonthlyReturnsProps) {
  const entries = Object.entries(data).sort();
  if (entries.length === 0) return null;

  const years = new Map<string, (number | null)[]>();
  for (const [key, value] of entries) {
    const [year, month] = key.split("-");
    if (!years.has(year)) {
      years.set(year, new Array(12).fill(null));
    }
    const monthIdx = parseInt(month, 10) - 1;
    years.get(year)![monthIdx] = value;
  }

  return (
    <ChartCard title="Monthly Returns" subtitle="R-multiples per month" height="h-auto">
      <div className="overflow-x-auto -mt-1">
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Year</th>
              {MONTHS.map((m) => (
                <th key={m} className="px-0.5 py-1.5 text-center font-medium text-muted-foreground w-12">
                  {m}
                </th>
              ))}
              <th className="px-2 py-1.5 text-center font-medium text-muted-foreground">YTD</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(years.entries()).map(([year, months]) => {
              const ytd = months.reduce<number>((sum, v) => sum + (v ?? 0), 0);
              return (
                <tr key={year}>
                  <td className="px-2 py-1 font-semibold tabular-nums text-muted-foreground">{year}</td>
                  {months.map((value, idx) => (
                    <td key={idx} className="px-0.5 py-0.5">
                      <div
                        className={cn(
                          "flex h-7 items-center justify-center rounded-md tabular-nums font-medium text-[10px] transition-colors",
                          cellColor(value)
                        )}
                        title={value !== null ? `${MONTHS[idx]} ${year}: ${formatR(value)}` : "No data"}
                      >
                        {value !== null ? formatR(value) : ""}
                      </div>
                    </td>
                  ))}
                  <td className="px-0.5 py-0.5">
                    <div
                      className={cn(
                        "flex h-7 items-center justify-center rounded-md tabular-nums font-bold text-[10px]",
                        cellColor(ytd)
                      )}
                    >
                      {formatR(ytd)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Color legend */}
        <div className="mt-3 flex items-center justify-center gap-3 text-[9px] text-muted-foreground">
          <div className="flex items-center gap-1">
            <div className="h-2.5 w-2.5 rounded-sm bg-loss/60" />
            <span>&lt; -5R</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-2.5 w-2.5 rounded-sm bg-loss/20" />
            <span>-2R to 0</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-2.5 w-2.5 rounded-sm bg-profit/20" />
            <span>0 to +2R</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-2.5 w-2.5 rounded-sm bg-profit/60" />
            <span>&gt; +5R</span>
          </div>
        </div>
      </div>
    </ChartCard>
  );
}
