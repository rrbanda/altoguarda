/**
 * useAnalysisStream — connects to the SSE analysis stream and
 * maintains a live phase state machine based on real Hermes events.
 *
 * Uses useReducer to avoid cascading setState calls inside effects.
 * Falls back gracefully if SSE is unavailable.
 */

"use client";

import { useEffect, useReducer, useRef, useCallback } from "react";

/* ── Types ──────────────────────────────────────────────── */

export type PhaseKey = "technical" | "fundamental" | "sentiment" | "news" | "debate" | "risk";

export interface ToolEvent {
  name: string;
  preview: string;
  status: "running" | "complete";
  startedAt: number;
  duration?: number;
}

export interface LivePhaseState {
  key: PhaseKey;
  status: "pending" | "active" | "complete";
  tools: ToolEvent[];
  currentActivity?: string;
  startedAt?: number;
  completedAt?: number;
}

/** Payload from backend `analysis.complete` (trigger/stream). */
export interface AnalysisCompleteMeta {
  runId?: string;
  convictionRating?: string | null;
  status?: string;
  hasResultPayload?: boolean;
  completedPhases?: string[];
}

export interface ThinkingEntry {
  text: string;
  timestamp: number;
}

export interface ToolLogEntry {
  phase: PhaseKey | null;
  tool: string;
  preview: string;
  timestamp: number;
}

export interface AnalysisStreamState {
  phases: LivePhaseState[];
  currentPhase: PhaseKey | null;
  agentThinking: string | null;
  agentWriting: string | null;
  lastToolPreview: string | null;
  elapsedSeconds: number;
  isComplete: boolean;
  isConnected: boolean;
  error: string | null;
  completeMeta: AnalysisCompleteMeta | null;
  phaseWritingBuffers: Partial<Record<PhaseKey, string>>;
  thinkingLog: ThinkingEntry[];
  toolLog: ToolLogEntry[];
}

const ALL_PHASES: PhaseKey[] = ["technical", "fundamental", "sentiment", "news", "debate", "risk"];

function initPhases(): LivePhaseState[] {
  return ALL_PHASES.map((key) => ({
    key,
    status: "pending",
    tools: [],
  }));
}

function initState(): AnalysisStreamState {
  return {
    phases: initPhases(),
    currentPhase: null,
    agentThinking: null,
    agentWriting: null,
    lastToolPreview: null,
    elapsedSeconds: 0,
    isComplete: false,
    isConnected: false,
    error: null,
    completeMeta: null,
    phaseWritingBuffers: {},
    thinkingLog: [],
    toolLog: [],
  };
}

/* ── Reducer ────────────────────────────────────────────── */

type Action =
  | { type: "RESET" }
  | { type: "TICK"; seconds: number }
  | { type: "CONNECTED" }
  | { type: "DISCONNECTED" }
  | { type: "PHASE_ACTIVE"; phase: PhaseKey; tool: string; preview: string }
  | { type: "PHASE_TOOL"; phase: PhaseKey; tool: string; preview: string }
  | { type: "PHASE_COMPLETE"; phase: PhaseKey }
  | { type: "THINKING"; text: string }
  | { type: "CLEAR_THINKING" }
  | { type: "WRITING"; text: string; phase: PhaseKey | null }
  | { type: "TOOL_EVENT"; tool: string; preview: string }
  | { type: "COMPLETE"; meta?: AnalysisCompleteMeta }
  | { type: "ERROR"; message: string };

function updatePhase(
  phases: LivePhaseState[],
  key: PhaseKey,
  updater: (p: LivePhaseState) => LivePhaseState
): LivePhaseState[] {
  return phases.map((p) => (p.key === key ? updater(p) : p));
}

function reducer(state: AnalysisStreamState, action: Action): AnalysisStreamState {
  const now = Date.now();
  switch (action.type) {
    case "RESET":
      return initState();

    case "TICK":
      return { ...state, elapsedSeconds: action.seconds };

    case "CONNECTED":
      return { ...state, isConnected: true };

    case "DISCONNECTED":
      return { ...state, isConnected: false };

    case "PHASE_ACTIVE":
      return {
        ...state,
        currentPhase: action.phase,
        lastToolPreview: action.preview || action.tool,
        agentWriting: null,
        phases: updatePhase(state.phases, action.phase, (p) =>
          p.status === "complete"
            ? p
            : {
                ...p,
                status: "active",
                startedAt: p.startedAt ?? now,
                currentActivity: action.preview || action.tool,
                tools: [
                  ...p.tools,
                  {
                    name: action.tool,
                    preview: action.preview,
                    status: "running" as const,
                    startedAt: now,
                  },
                ],
              }
        ),
      };

    case "PHASE_TOOL":
      return {
        ...state,
        lastToolPreview: action.preview || action.tool,
        toolLog: [...state.toolLog, { phase: action.phase, tool: action.tool, preview: action.preview, timestamp: now }],
        phases: updatePhase(state.phases, action.phase, (p) => ({
          ...p,
          currentActivity: action.preview || action.tool,
          tools: [
            ...p.tools.map((t) =>
              t.status === "running"
                ? { ...t, status: "complete" as const, duration: (now - t.startedAt) / 1000 }
                : t
            ),
            {
              name: action.tool,
              preview: action.preview,
              status: "running" as const,
              startedAt: now,
            },
          ],
        })),
      };

    case "PHASE_COMPLETE":
      return {
        ...state,
        phases: updatePhase(state.phases, action.phase, (p) => ({
          ...p,
          status: "complete",
          completedAt: now,
          currentActivity: undefined,
          tools: p.tools.map((t) =>
            t.status === "running"
              ? { ...t, status: "complete" as const, duration: (now - t.startedAt) / 1000 }
              : t
          ),
        })),
      };

    case "THINKING": {
      const log = state.thinkingLog.length >= 200
        ? [...state.thinkingLog.slice(1), { text: action.text, timestamp: now }]
        : [...state.thinkingLog, { text: action.text, timestamp: now }];
      return { ...state, agentThinking: action.text, thinkingLog: log };
    }

    case "CLEAR_THINKING":
      return { ...state, agentThinking: null };

    case "WRITING": {
      const phase = action.phase;
      const buffers = { ...state.phaseWritingBuffers };
      if (phase) {
        buffers[phase] = (buffers[phase] ?? "") + action.text;
      }
      return { ...state, agentWriting: action.text, phaseWritingBuffers: buffers };
    }

    case "TOOL_EVENT":
      return {
        ...state,
        lastToolPreview: action.preview || action.tool,
        toolLog: [...state.toolLog, { phase: state.currentPhase, tool: action.tool, preview: action.preview, timestamp: now }],
      };

    case "COMPLETE": {
      const done = new Set(action.meta?.completedPhases ?? []);
      return {
        ...state,
        isComplete: true,
        completeMeta: action.meta ?? state.completeMeta,
        agentThinking: null,
        agentWriting: null,
        phases: state.phases.map((p) => {
          if (p.status === "active" || done.has(p.key)) {
            return {
              ...p,
              status: "complete" as const,
              completedAt: p.completedAt ?? now,
            };
          }
          return p;
        }),
      };
    }

    case "ERROR":
      return { ...state, error: action.message };

    default:
      return state;
  }
}

/* ── Hook ───────────────────────────────────────────────── */

export function useAnalysisStream(symbol: string | null): AnalysisStreamState {
  const [state, dispatch] = useReducer(reducer, undefined, initState);

  const eventSourceRef = useRef<EventSource | null>(null);
  const tickerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const thinkingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearThinkingLater = useCallback(() => {
    if (thinkingTimeoutRef.current) clearTimeout(thinkingTimeoutRef.current);
    thinkingTimeoutRef.current = setTimeout(() => dispatch({ type: "CLEAR_THINKING" }), 8000);
  }, []);

  useEffect(() => {
    if (!symbol) return;

    dispatch({ type: "RESET" });

    const startTime = Date.now();
    tickerRef.current = setInterval(() => {
      dispatch({ type: "TICK", seconds: Math.floor((Date.now() - startTime) / 1000) });
    }, 1000);

    const es = new EventSource(`/api/analysis/stream?symbol=${symbol}`);
    eventSourceRef.current = es;

    es.onopen = () => dispatch({ type: "CONNECTED" });
    es.onerror = () => dispatch({ type: "DISCONNECTED" });

    es.addEventListener("analysis.started", () => dispatch({ type: "CONNECTED" }));

    es.addEventListener("phase.active", (e) => {
      try {
        const data = JSON.parse(e.data) as { phase: PhaseKey; tool: string; preview: string };
        dispatch({ type: "PHASE_ACTIVE", ...data });
      } catch { /* ignore */ }
    });

    es.addEventListener("phase.tool", (e) => {
      try {
        const data = JSON.parse(e.data) as { phase: PhaseKey; tool: string; preview: string };
        dispatch({ type: "PHASE_TOOL", ...data });
      } catch { /* ignore */ }
    });

    es.addEventListener("phase.complete", (e) => {
      try {
        const data = JSON.parse(e.data) as { phase: PhaseKey };
        dispatch({ type: "PHASE_COMPLETE", phase: data.phase });
      } catch { /* ignore */ }
    });

    es.addEventListener("agent.thinking", (e) => {
      try {
        const data = JSON.parse(e.data) as { text: string };
        dispatch({ type: "THINKING", text: data.text });
        clearThinkingLater();
      } catch { /* ignore */ }
    });

    es.addEventListener("agent.writing", (e) => {
      try {
        const data = JSON.parse(e.data) as { text: string; phase: PhaseKey | null };
        dispatch({ type: "WRITING", text: data.text, phase: data.phase });
      } catch { /* ignore */ }
    });

    es.addEventListener("agent.tool", (e) => {
      try {
        const data = JSON.parse(e.data) as { tool: string; preview: string };
        dispatch({ type: "TOOL_EVENT", ...data });
      } catch { /* ignore */ }
    });

    es.addEventListener("analysis.complete", (e) => {
      let meta: AnalysisCompleteMeta | undefined;
      try {
        meta = JSON.parse(e.data) as AnalysisCompleteMeta;
      } catch {
        meta = undefined;
      }
      dispatch({ type: "COMPLETE", meta });
      es.close();
    });

    es.addEventListener("analysis.error", (e) => {
      try {
        const data = JSON.parse(e.data) as { message: string };
        dispatch({ type: "ERROR", message: data.message });
      } catch {
        dispatch({ type: "ERROR", message: "Analysis stream error" });
      }
      es.close();
    });

    return () => {
      es.close();
      eventSourceRef.current = null;
      if (tickerRef.current) clearInterval(tickerRef.current);
      if (thinkingTimeoutRef.current) clearTimeout(thinkingTimeoutRef.current);
    };
  }, [symbol, clearThinkingLater]);

  return state;
}
