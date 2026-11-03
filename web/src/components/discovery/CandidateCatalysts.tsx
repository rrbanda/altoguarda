"use client";

import { CalendarDays, Newspaper, CircleDollarSign } from "lucide-react";
import { useNews } from "@/lib/hooks/use-news";
import { useCorporateActions } from "@/lib/hooks/use-corporate-actions";

function daysAgoLabel(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const d = Math.floor(ms / 86_400_000);
  if (d <= 0) return "today";
  if (d === 1) return "1d ago";
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function earningsLabel(earningsDays: number | null | undefined): string | null {
  if (earningsDays == null) return null;
  if (earningsDays <= 0) return "Earnings today / overdue";
  if (earningsDays === 1) return "Earnings in 1 day";
  return `Earnings in ${earningsDays} days`;
}

/**
 * Detail-panel catalysts: earnings timing, recent headlines, upcoming ex-div.
 * Broker news / corporate-actions may 501 — degrade gracefully.
 */
export function CandidateCatalysts({
  symbol,
  earningsDays,
}: {
  symbol: string;
  earningsDays: number | null;
}) {
  const { data: newsData, error: newsError, isLoading: newsLoading } = useNews({
    symbols: symbol,
    limit: 5,
    enabled: Boolean(symbol),
  });
  const {
    data: caData,
    error: caError,
    isLoading: caLoading,
  } = useCorporateActions([symbol], Boolean(symbol));

  const headlines = (newsData?.news ?? []).slice(0, 3);
  const now = Date.now();
  const exDivs = (caData?.corporate_actions ?? [])
    .filter((a) => {
      const type = (
        a.corporate_actions_type ||
        a.ca_sub_type ||
        a.sub_type ||
        ""
      ).toLowerCase();
      return type.includes("dividend") || type.includes("cash");
    })
    .filter((a) => {
      if (!a.ex_date) return false;
      const t = new Date(a.ex_date).getTime();
      return Number.isFinite(t) && t >= now - 7 * 86_400_000;
    })
    .slice(0, 2);

  const earn = earningsLabel(earningsDays);
  const showNewsEmpty = !newsLoading && (newsError || headlines.length === 0);
  const showCaEmpty = !caLoading && (caError || exDivs.length === 0);

  return (
    <div className="rounded-xl border border-border p-3 space-y-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Catalysts
      </p>

      {earn && (
        <div className="flex items-start gap-2 text-xs">
          <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-regime-cautious" />
          <span
            className={
              earningsDays != null && earningsDays <= 7
                ? "font-medium text-regime-cautious"
                : "text-foreground/90"
            }
          >
            {earn}
          </span>
        </div>
      )}

      {!earn && !newsLoading && headlines.length === 0 && showCaEmpty && (
        <p className="text-[11px] text-muted-foreground">
          No earnings date on file for this name.
        </p>
      )}

      {headlines.map((n) => (
        <a
          key={n.id}
          href={n.url || undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-start gap-2 text-xs hover:text-accent"
        >
          <Newspaper className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="leading-snug">
            <span className="text-foreground/90 line-clamp-2">{n.headline}</span>
            <span className="mt-0.5 block text-[10px] text-muted-foreground">
              {n.source ? `${n.source} · ` : ""}
              {daysAgoLabel(n.created_at || n.updated_at)}
            </span>
          </span>
        </a>
      ))}

      {showNewsEmpty && (
        <p className="flex items-start gap-2 text-[11px] text-muted-foreground">
          <Newspaper className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {newsError ? "Headlines unavailable from broker" : "No recent headlines"}
        </p>
      )}

      {exDivs.map((a) => (
        <div key={a.id} className="flex items-start gap-2 text-xs">
          <CircleDollarSign className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span>
            Ex-div {a.ex_date}
            {a.cash ? ` · $${a.cash}` : ""}
            {a.description ? ` · ${a.description}` : ""}
          </span>
        </div>
      ))}

      {!showCaEmpty && caLoading && (
        <p className="text-[11px] text-muted-foreground">Loading corporate actions…</p>
      )}
    </div>
  );
}
