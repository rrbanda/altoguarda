"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { TradeUpdate } from "@/lib/broker/types";

type StreamStatus = "connecting" | "connected" | "disconnected" | "unavailable";

interface UseTradeUpdatesReturn {
  updates: TradeUpdate[];
  isConnected: boolean;
  status: StreamStatus;
  error: string | null;
}

/**
 * Hook to subscribe to real-time trade updates via SSE.
 * Connects to /api/trade-updates/stream and receives push events
 * for fills, cancels, rejections, etc.
 *
 * Handles graceful degradation when the broker WebSocket is unavailable
 * (SSE stream stays open with heartbeats, status reflects "unavailable").
 */
export function useTradeUpdates(maxHistory = 50): UseTradeUpdatesReturn {
  const [updates, setUpdates] = useState<TradeUpdate[]>([]);
  const [status, setStatus] = useState<StreamStatus>("connecting");
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (eventSourceRef.current) return;

    setStatus("connecting");
    const es = new EventSource("/api/trade-updates/stream");
    eventSourceRef.current = es;

    es.onopen = () => {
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
          if (data.ws_state === "unavailable") {
            setStatus("unavailable");
          } else if (data.ws_state === "connected") {
            setStatus("connected");
          } else {
            setStatus("connected");
          }
        }

        if (data.type === "connection") {
          setStatus(data.state === "connected" ? "connected" : "disconnected");
        }
      } catch {
        // Ignore parse errors
      }
    };

    es.onerror = () => {
      setStatus("disconnected");
      setError("Connection lost, reconnecting...");
      es.close();
      eventSourceRef.current = null;

      reconnectTimerRef.current = setTimeout(connect, 5000);
    };
  }, [maxHistory]);

  useEffect(() => {
    connect();
    return () => {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, [connect]);

  return {
    updates,
    isConnected: status === "connected",
    status,
    error,
  };
}
