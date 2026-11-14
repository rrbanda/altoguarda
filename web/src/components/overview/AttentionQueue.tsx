"use client";

import Link from "next/link";
import { Bell, ChevronRight, ShieldCheck } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

export type AttentionSeverity = "critical" | "warning" | "info";

export interface AttentionItem {
  id: string;
  severity: AttentionSeverity;
  type: string;
  icon: React.ElementType;
  title: string;
  subtitle: string;
  actionHref?: string;
  timestamp?: string;
}

const severityStyles = {
  critical: {
    border: "border-l-red-500",
    bg: "hover:bg-red-500/5",
    iconColor: "text-red-500",
    iconBg: "bg-red-500/10",
  },
  warning: {
    border: "border-l-amber-500",
    bg: "hover:bg-amber-500/5",
    iconColor: "text-amber-500",
    iconBg: "bg-amber-500/10",
  },
  info: {
    border: "border-l-accent",
    bg: "hover:bg-accent/5",
    iconColor: "text-accent",
    iconBg: "bg-accent/10",
  },
} as const;

function AttentionRow({ item }: { item: AttentionItem }) {
  const style = severityStyles[item.severity];
  const Icon = item.icon;

  const content = (
    <div
      className={cn(
        "flex items-center gap-3 px-4 py-3 border-l-4 transition-colors",
        style.border,
        style.bg
      )}
    >
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
          style.iconBg
        )}
      >
        <Icon className={cn("h-4 w-4", style.iconColor)} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{item.title}</p>
        <p className="text-xs text-muted-foreground truncate">
          {item.subtitle}
        </p>
      </div>
      {item.actionHref && (
        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
      )}
    </div>
  );

  if (item.actionHref) {
    return <Link href={item.actionHref}>{content}</Link>;
  }
  return content;
}

const MAX_VISIBLE = 8;

export function AttentionQueue({ items }: { items: AttentionItem[] }) {
  const visible = items.slice(0, MAX_VISIBLE);
  const actionCount = items.filter(
    (i) => i.severity === "critical" || i.severity === "warning"
  ).length;

  return (
    <Card variant="glass" className="p-0 overflow-hidden h-full" noHover>
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <Bell className="h-4 w-4 text-accent" />
        <CardTitle>Attention Required</CardTitle>
        {actionCount > 0 && (
          <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500/10 px-1.5 text-[10px] font-bold text-amber-500">
            {actionCount}
          </span>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-profit">
          <ShieldCheck className="h-4 w-4" />
          <span className="font-medium">
            All clear — nothing needs your attention
          </span>
        </div>
      ) : (
        <div className="divide-y divide-border/50 max-h-[360px] overflow-y-auto stagger-children">
          {visible.map((item) => (
            <AttentionRow key={item.id} item={item} />
          ))}
          {items.length > MAX_VISIBLE && (
            <Link
              href="/alerts"
              className="flex items-center justify-center gap-1 px-4 py-2.5 text-xs font-medium text-accent hover:bg-accent/5 transition-colors"
            >
              View all {items.length} items
              <ChevronRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}
