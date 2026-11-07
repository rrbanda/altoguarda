"use client";

interface Props {
  lastSettledAt?: string;
}

function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function ReflectionsActionBar({ lastSettledAt }: Props) {
  return (
    <div className="reflections-action-bar">
      <span className="text-xs text-muted-foreground">
        {lastSettledAt
          ? `Settled ${formatTimeAgo(lastSettledAt)}`
          : "No reflections yet"}
      </span>

      <div className="flex-1" />

      <span className="hidden text-[10px] text-muted-foreground/60 lg:inline">
        ↑↓ navigate · Enter expand · Esc back
      </span>
    </div>
  );
}
