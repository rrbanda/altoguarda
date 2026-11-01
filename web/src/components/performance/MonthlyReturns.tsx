"use client";

import { Card, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

interface MonthlyReturnsProps {
  /** Map of "YYYY-MM" → return percentage */
  data: Record<string, number>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function MonthlyReturns({ data }: MonthlyReturnsProps) {
  const entries = Object.entries(data).sort();
  if (entries.length === 0) return null;

  // Group by year
  const years = new Map<string, (number | null)[]>();
  for (const [key, value] of entries) {
    const [year, month] = key.split("-");
    if (!years.has(year)) {
      years.set(year, new Array(12).fill(null));
    }
    const monthIdx = parseInt(month, 10) - 1;
    years.get(year)![monthIdx] = value;
  }

  function cellColor(value: number | null): string {
    if (value === null) return "bg-muted/30";
    if (value >= 5) return "bg-profit/60 text-white";
    if (value >= 2) return "bg-profit/40";
    if (value >= 0) return "bg-profit/20";
    if (value >= -2) return "bg-loss/20";
    if (value >= -5) return "bg-loss/40";
    return "bg-loss/60 text-white";
  }

  return (
    <Card>
      <CardTitle>Monthly Returns</CardTitle>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Year</th>
              {MONTHS.map((m) => (
                <th key={m} className="px-1 py-1.5 text-center font-medium text-muted-foreground w-12">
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
                        title={value !== null ? `${MONTHS[idx]} ${year}: ${value >= 0 ? "+" : ""}${value.toFixed(1)}%` : "No data"}
                      >
                        {value !== null ? `${value >= 0 ? "+" : ""}${value.toFixed(1)}` : ""}
                      </div>
                    </td>
                  ))}
                  <td className="px-0.5 py-0.5">
                    <div
                      className={cn(
                        "flex h-7 items-center justify-center rounded-md tabular-nums font-bold text-[10px]",
                        cellColor(ytd ?? 0)
                      )}
                    >
                      {(ytd ?? 0) >= 0 ? "+" : ""}{(ytd ?? 0).toFixed(1)}%
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
