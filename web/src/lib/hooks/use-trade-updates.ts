"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { TradeUpdate } from "@/lib/broker/types";

interface UseTradeUpdatesReturn {
  updates: TradeUpdate[];
  isConnected: boolean;
  error: string | null;
}

/**
 * Hook to subscribe to real-time trade updates via SSE.
 * Connects to /api/trade-updates/stream and receives push events
 * for fills, cancels, rejections, etc.
 */
export function useTradeUpdates(maxHistory = 50): UseTradeUpdatesReturn {
  const [updates, setUpdates] = useState<TradeUpdate[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const connect = useCallback(() => {
    if (eventSourceRef.current) return;

    const es = new EventSource("/api/trade-updates/stream");
    eventSourceRef.current = es;

    es.onopen = () => {
      setIsConnected(true);
      setError(null);
    };

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "trade_update") {
          setUpdates((prev) => {
            const next = [data, ...prev];
            return next.slice(0, maxHistory);
          });
        }

        if (data.type === "connected" || data.type === "heartbeat") {
          setIsConnected(true);
        }
      } catch {
        // Ignore parse errors
      }
    };

    es.onerror = () => {
      setIsConnected(false);
      setError("Connection lost, reconnecting...");
      es.close();
      eventSourceRef.current = null;

      // Reconnect after 5 seconds
      setTimeout(connect, 5000);
    };
  }, [maxHistory]);

  useEffect(() => {
    connect();
    return () => {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
    };
  }, [connect]);

  return { updates, isConnected, error };
}
