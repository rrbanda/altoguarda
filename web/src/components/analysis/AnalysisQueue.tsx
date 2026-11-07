"use client";

import { X, Loader2, CheckCircle2, XCircle, Clock, Trash2, ListX } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import type { QueueItem } from "@/lib/hooks/use-analysis-queue";
import { getConviction } from "./conviction";

export function AnalysisQueue({
  items,
  pendingCount,
  completedCount,
  failedCount,
  totalCount,
  onRemove,
  onClearCompleted,
  onCancelAll,
}: {
  items: QueueItem[];
  pendingCount: number;
  completedCount: number;
  failedCount: number;
  totalCount: number;
  onRemove: (symbol: string) => void;
  onClearCompleted: () => void;
  onCancelAll: () => void;
}) {
  if (totalCount === 0) return null;

  const doneCount = completedCount + failedCount;
  const progress = totalCount > 0 ? (doneCount / totalCount) * 100 : 0;
  const hasFinished = doneCount > 0;

  return (
    <div className="analysis-queue">
      <div className="analysis-queue__header">
        <div className="analysis-queue__title">
          <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
            Queue
          </span>
          <span className="analysis-queue__badge">
            {doneCount}/{totalCount}
          </span>
        </div>
        <div className="analysis-queue__actions">
          {hasFinished && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="analysis-queue__action-btn"
              title="Clear finished"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={onCancelAll}
              className="analysis-queue__action-btn analysis-queue__action-btn--cancel"
              title="Cancel all pending"
            >
              <ListX className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="analysis-queue__progress">
        <div
          className="analysis-queue__progress-bar"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="analysis-queue__list">
        <AnimatePresence initial={false}>
          {items.map((item, i) => (
            <motion.div
              key={item.symbol}
              layout
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              transition={{ duration: 0.2, delay: i * 0.03 }}
            >
              <QueueRow item={item} onRemove={onRemove} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function QueueRow({
  item,
  onRemove,
}: {
  item: QueueItem;
  onRemove: (symbol: string) => void;
}) {
  const conviction =
    item.convictionRating ? getConviction(item.convictionRating) : null;

  return (
    <div
      className={cn(
        "analysis-queue__row",
        item.status === "running" && "analysis-queue__row--running",
        item.status === "completed" && "analysis-queue__row--completed",
        item.status === "failed" && "analysis-queue__row--failed"
      )}
    >
      <div className="analysis-queue__row-icon">
        {item.status === "pending" && (
          <Clock className="h-3 w-3 text-muted-foreground" />
        )}
        {item.status === "running" && (
          <Loader2 className="h-3 w-3 text-accent animate-spin" />
        )}
        {item.status === "completed" && (
          <CheckCircle2 className="h-3 w-3 text-gain" />
        )}
        {item.status === "failed" && (
          <XCircle className="h-3 w-3 text-loss" />
        )}
      </div>

      <span className="analysis-queue__row-symbol">{item.symbol}</span>

      <span className="analysis-queue__row-meta">
        {item.status === "running" && (
          <span className="text-[10px] text-accent">Analyzing…</span>
        )}
        {item.status === "completed" && conviction && (
          <span className={cn("text-[10px] font-semibold", conviction.text)}>
            {conviction.label}
          </span>
        )}
        {item.status === "failed" && (
          <span className="text-[10px] text-loss">Failed</span>
        )}
      </span>

      {item.status === "pending" && (
        <button
          type="button"
          onClick={() => onRemove(item.symbol)}
          className="analysis-queue__row-remove"
          title={`Remove ${item.symbol}`}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
