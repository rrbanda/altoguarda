"use client";

import { useState, useCallback, useRef, useEffect } from "react";

export interface QueueItem {
  symbol: string;
  status: "pending" | "running" | "completed" | "failed";
  runId?: string;
  addedAt: number;
  startedAt?: number;
  completedAt?: number;
  convictionRating?: string;
  error?: string;
}

export interface AnalysisQueueState {
  items: QueueItem[];
  isActive: boolean;
  currentSymbol: string | null;
  pendingCount: number;
  completedCount: number;
  failedCount: number;
  totalCount: number;
}

export interface AnalysisQueueActions {
  enqueue: (symbols: string[]) => void;
  remove: (symbol: string) => void;
  markRunning: (symbol: string, runId: string) => void;
  markCompleted: (symbol: string, convictionRating?: string) => void;
  markFailed: (symbol: string, error?: string) => void;
  nextPending: () => string | null;
  clearCompleted: () => void;
  clearAll: () => void;
}

const STORAGE_KEY = "analysis_queue";

function loadQueue(): QueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QueueItem[];
    return parsed.filter(
      (item) => item.status === "pending" || item.status === "running"
    );
  } catch {
    return [];
  }
}

function saveQueue(items: QueueItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* quota exceeded */
  }
}

export function useAnalysisQueue(): AnalysisQueueState & AnalysisQueueActions {
  const [items, setItems] = useState<QueueItem[]>(loadQueue);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    saveQueue(items);
  }, [items]);

  const enqueue = useCallback((symbols: string[]) => {
    setItems((prev) => {
      const existing = new Set(prev.map((i) => i.symbol));
      const now = Date.now();
      const newItems = symbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s && /^[A-Z.]{1,10}$/.test(s) && !existing.has(s))
        .map(
          (symbol): QueueItem => ({
            symbol,
            status: "pending",
            addedAt: now,
          })
        );
      return [...prev, ...newItems];
    });
  }, []);

  const remove = useCallback((symbol: string) => {
    setItems((prev) => prev.filter((i) => i.symbol !== symbol));
  }, []);

  const markRunning = useCallback((symbol: string, runId: string) => {
    setItems((prev) =>
      prev.map((i) =>
        i.symbol === symbol
          ? { ...i, status: "running" as const, runId, startedAt: Date.now() }
          : i
      )
    );
  }, []);

  const markCompleted = useCallback(
    (symbol: string, convictionRating?: string) => {
      setItems((prev) =>
        prev.map((i) =>
          i.symbol === symbol
            ? {
                ...i,
                status: "completed" as const,
                completedAt: Date.now(),
                convictionRating,
              }
            : i
        )
      );
    },
    []
  );

  const markFailed = useCallback((symbol: string, error?: string) => {
    setItems((prev) =>
      prev.map((i) =>
        i.symbol === symbol
          ? {
              ...i,
              status: "failed" as const,
              completedAt: Date.now(),
              error,
            }
          : i
      )
    );
  }, []);

  const nextPending = useCallback((): string | null => {
    const next = itemsRef.current.find((i) => i.status === "pending");
    return next?.symbol ?? null;
  }, []);

  const clearCompleted = useCallback(() => {
    setItems((prev) =>
      prev.filter((i) => i.status !== "completed" && i.status !== "failed")
    );
  }, []);

  const clearAll = useCallback(() => {
    setItems([]);
  }, []);

  const currentSymbol =
    items.find((i) => i.status === "running")?.symbol ?? null;
  const pendingCount = items.filter((i) => i.status === "pending").length;
  const completedCount = items.filter((i) => i.status === "completed").length;
  const failedCount = items.filter((i) => i.status === "failed").length;

  return {
    items,
    isActive: pendingCount > 0 || currentSymbol !== null,
    currentSymbol,
    pendingCount,
    completedCount,
    failedCount,
    totalCount: items.length,
    enqueue,
    remove,
    markRunning,
    markCompleted,
    markFailed,
    nextPending,
    clearCompleted,
    clearAll,
  };
}
