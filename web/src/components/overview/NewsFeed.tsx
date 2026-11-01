"use client";

import { Card, CardTitle } from "@/components/ui/Card";
import { useNews } from "@/lib/hooks/use-news";
import { Newspaper, ExternalLink } from "lucide-react";

function timeAgo(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function NewsFeed({ symbols }: { symbols?: string }) {
  const { data, isLoading, error } = useNews({ symbols, limit: 10 });

  if (error) return null;

  const articles = data?.news ?? [];

  return (
    <Card variant="glass" className="p-6 h-full flex flex-col">
      <div className="flex items-center gap-2 mb-4">
        <Newspaper className="h-4 w-4 text-accent" />
        <CardTitle className="text-xs">Market News</CardTitle>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-14 rounded-lg bg-muted/20 animate-pulse"
            />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="text-sm text-muted-foreground py-4 text-center">
          No news articles
        </div>
      ) : (
        <div className="space-y-3 flex-1 overflow-y-auto">
          {articles.map((article) => (
            <a
              key={article.id}
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block group"
            >
              <div className="rounded-lg px-2 py-2 hover:bg-muted/30 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-medium leading-snug group-hover:text-accent transition-colors line-clamp-2">
                    {article.headline}
                  </h4>
                  <ExternalLink className="h-3 w-3 text-muted-foreground flex-shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
                  <span>{article.source}</span>
                  <span>•</span>
                  <span>{timeAgo(article.created_at)}</span>
                  {article.symbols.length > 0 && (
                    <>
                      <span>•</span>
                      <span className="font-medium">
                        {article.symbols.slice(0, 3).join(", ")}
                        {article.symbols.length > 3 && "..."}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </Card>
  );
}
