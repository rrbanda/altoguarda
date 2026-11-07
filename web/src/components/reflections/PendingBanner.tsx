"use client";

import { Clock, RefreshCw, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useTriggerSettlement } from "@/lib/hooks/use-reflections";

interface Props {
  count: number;
  failedCount: number;
}

export function PendingBanner({ count, failedCount }: Props) {
  const { trigger, isMutating } = useTriggerSettlement();

  if (count === 0 && failedCount === 0) return null;

  return (
    <Card className="border-amber-500/30 bg-amber-500/5 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-full bg-amber-500/10 p-2">
          <Clock className="h-4 w-4 text-amber-500" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold">
            {count > 0 && `${count} trade${count > 1 ? "s" : ""} awaiting reflection`}
            {count > 0 && failedCount > 0 && " · "}
            {failedCount > 0 && (
              <span className="text-red-500">
                {failedCount} failed
              </span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            The agent will analyze each closed trade and write a reflection with
            thesis outcome and lesson.
          </p>
        </div>
        <button
          onClick={() => trigger()}
          disabled={isMutating}
          className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-500 transition-colors hover:bg-amber-500/20 disabled:opacity-50"
        >
          {isMutating ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="h-3 w-3" />
          )}
          Run Settlement
        </button>
      </div>
    </Card>
  );
}
