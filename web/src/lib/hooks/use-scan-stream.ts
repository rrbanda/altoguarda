"use client";

import { useEffect, useReducer, useCallback } from "react";

/* ── Types ──────────────────────────────────────────────── */

export interface StockResult {
  symbol: string;
  companyName?: string;
  score: number;
  setupType: string;
  currentPrice?: number;
  entryZone?: string;
  stopArea?: string;
  targetArea?: string;
  rewardToRisk?: number;
  volumeSignal?: string;
  relativeStrength?: number;
  sector?: string;
  earningsDays?: number;
  riskNote?: string;
  trendStatus?: string;
  actionQueue?: string;
  baseScore?: number;
  sepaPassCount?: number;
}

export interface ScanToolEntry {
  tool: string;
  label: string;
  symbol: string | null;
  timestamp: number;
}

export interface ScanCandidate {
  symbol: string;
  source: string;
  price?: number;
  changePct?: number;
  status: "pending" | "analyzing" | "scored" | "done";
  lastTool?: string;
  lastToolLabel?: string;
  result?: StockResult;
}

export interface ScanStreamState {
  candidates: ScanCandidate[];
  currentSymbol: string | null;
  progress: number;
  total: number;
  lastTool: string | null;
  lastToolLabel: string | null;
  agentText: string | null;
  isComplete: boolean;
  isConnected: boolean;
  error: string | null;
  elapsedSeconds: number;
  phase: string | null;
  phaseMessage: string | null;
  pipelineAdded: number;
  lastCompleteSummary: string | null;
  toolLog: ScanToolEntry[];
}

/* ── Reducer ────────────────────────────────────────────── */

type Action =
  | { type: "RESET" }
  | { type: "TICK" }
  | { type: "CONNECTED" }
  | { type: "DISCONNECTED" }
  | {
      type: "STARTED";
      candidates: Array<{
        symbol: string;
        source: string;
        price?: number;
        changePct?: number;
      }>;
    }
  | { type: "PHASE"; phase: string; message: string }
  | { type: "ANALYZING"; symbol: string; progress: number; total: number }
  | { type: "TOOL"; tool: string; label: string; symbol: string | null; progress: number; total: number }
  | { type: "WRITING"; text: string; symbol: string | null }
  | { type: "STOCK_COMPLETE"; symbol: string; progress: number; total: number; result: StockResult; pipeline?: boolean }
  | { type: "COMPLETE"; analyzed: number; total: number; pipelineAdded?: number; qualified?: number }
  | { type: "ERROR"; message: string };

const initialState: ScanStreamState = {
  candidates: [],
  currentSymbol: null,
  progress: 0,
  total: 0,
  lastTool: null,
  lastToolLabel: null,
  agentText: null,
  isComplete: false,
  isConnected: false,
  error: null,
  elapsedSeconds: 0,
  phase: null,
  phaseMessage: null,
  pipelineAdded: 0,
  lastCompleteSummary: null,
  toolLog: [],
};

function reducer(state: ScanStreamState, action: Action): ScanStreamState {
  switch (action.type) {
    case "RESET":
      return { ...initialState };
    case "TICK":
      return { ...state, elapsedSeconds: state.elapsedSeconds + 1 };
    case "CONNECTED":
      return { ...state, isConnected: true };
    case "DISCONNECTED":
      return { ...state, isConnected: false };
    case "PHASE":
      return {
        ...state,
        phase: action.phase,
        phaseMessage: action.message,
      };
    case "STARTED":
      return {
        ...state,
        total: action.candidates.length,
        phase: "universe",
        phaseMessage: `Found ${action.candidates.length} candidates`,
        candidates: action.candidates.map((c) => ({
          symbol: c.symbol,
          source: c.source,
          price: c.price,
          changePct: c.changePct,
          status: "pending" as const,
        })),
      };
    case "ANALYZING":
      return {
        ...state,
        currentSymbol: action.symbol,
        progress: action.progress,
        total: action.total,
        agentText: null,
        candidates: state.candidates.map((c) =>
          c.symbol === action.symbol
            ? { ...c, status: "analyzing" as const }
            : c.status === "analyzing"
              ? { ...c, status: "done" as const }
              : c
        ),
      };
    case "TOOL":
      return {
        ...state,
        lastTool: action.tool,
        lastToolLabel: action.label,
        progress: action.progress,
        toolLog: [
          ...state.toolLog,
          { tool: action.tool, label: action.label, symbol: action.symbol, timestamp: Date.now() },
        ],
        candidates: state.candidates.map((c) =>
          c.symbol === action.symbol
            ? { ...c, lastTool: action.tool, lastToolLabel: action.label }
            : c
        ),
      };
    case "WRITING":
      return {
        ...state,
        agentText: action.text,
      };
    case "STOCK_COMPLETE": {
      // Ensure late-arriving symbols still appear in the live grid
      const exists = state.candidates.some((c) => c.symbol === action.symbol);
      const candidates = exists
        ? state.candidates.map((c) =>
            c.symbol === action.symbol
              ? { ...c, status: "scored" as const, result: action.result }
              : c
          )
        : [
            ...state.candidates,
            {
              symbol: action.symbol,
              source: "pipeline",
              status: "scored" as const,
              result: action.result,
            },
          ];
      return {
        ...state,
        progress: action.progress,
        total: action.total || state.total,
        currentSymbol: null,
        lastTool: null,
        lastToolLabel: null,
        agentText: null,
        candidates,
        pipelineAdded: action.pipeline
          ? state.pipelineAdded + 1
          : state.pipelineAdded,
      };
    }
    case "COMPLETE": {
      const added = action.pipelineAdded ?? action.qualified ?? state.pipelineAdded;
      return {
        ...state,
        isComplete: true,
        progress: action.analyzed,
        total: action.total,
        currentSymbol: null,
        pipelineAdded: added,
        lastCompleteSummary:
          added > 0
            ? `Scan complete — ${added} in Qualified`
            : `Scan complete — no SEPA-qualified stocks this run`,
        phase: "complete",
        phaseMessage:
          added > 0
            ? `Scan complete — ${added} in Qualified`
            : `Scan complete — no SEPA-qualified stocks this run`,
        candidates: state.candidates.map((c) =>
          c.status === "analyzing" ? { ...c, status: "done" as const } : c
        ),
      };
    }
    case "ERROR":
      return { ...state, error: action.message, isComplete: true };
    default:
      return state;
  }
}

/* ── Hook ───────────────────────────────────────────────── */

export function useScanStream(scanId: string | null) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const reset = useCallback(() => dispatch({ type: "RESET" }), []);

  useEffect(() => {
    if (!scanId) return;
    dispatch({ type: "RESET" });

    const es = new EventSource(`/api/discover/scan/stream?scanId=${scanId}`);

    es.onopen = () => dispatch({ type: "CONNECTED" });
    es.onerror = () => dispatch({ type: "DISCONNECTED" });

    es.addEventListener("scan.phase", (e) => {
      const d = JSON.parse(e.data);
      dispatch({ type: "PHASE", phase: d.phase ?? "", message: d.message ?? "" });
    });

    es.addEventListener("scan.started", (e) => {
      const d = JSON.parse(e.data);
      dispatch({ type: "STARTED", candidates: d.candidates ?? [] });
    });

    es.addEventListener("scan.analyzing", (e) => {
      const d = JSON.parse(e.data);
      dispatch({
        type: "ANALYZING",
        symbol: d.symbol,
        progress: d.progress ?? 0,
        total: d.total ?? 0,
      });
    });

    es.addEventListener("scan.tool", (e) => {
      const d = JSON.parse(e.data);
      dispatch({
        type: "TOOL",
        tool: d.tool ?? "",
        label: d.label ?? "",
        symbol: d.symbol,
        progress: d.progress ?? 0,
        total: d.total ?? 0,
      });
    });

    es.addEventListener("scan.writing", (e) => {
      const d = JSON.parse(e.data);
      dispatch({ type: "WRITING", text: d.text ?? "", symbol: d.symbol });
    });

    es.addEventListener("scan.stock_complete", (e) => {
      const d = JSON.parse(e.data);
      dispatch({
        type: "STOCK_COMPLETE",
        symbol: d.symbol ?? "",
        progress: d.progress ?? 0,
        total: d.total ?? 0,
        result: d.result ?? { symbol: d.symbol, score: 0, setupType: "NONE" },
        pipeline: Boolean(d.pipeline),
      });
    });

    es.addEventListener("scan.complete", (e) => {
      const d = JSON.parse(e.data);
      dispatch({
        type: "COMPLETE",
        analyzed: d.analyzed ?? 0,
        total: d.total ?? 0,
        pipelineAdded: d.pipelineAdded,
        qualified: d.qualified,
      });
      es.close();
    });

    es.addEventListener("scan.error", (e) => {
      const d = JSON.parse(e.data);
      dispatch({ type: "ERROR", message: d.message ?? "Scan failed" });
      es.close();
    });

    // Elapsed timer — stops itself when scan completes
    let stopped = false;
    const timer = setInterval(() => {
      if (!stopped) dispatch({ type: "TICK" });
    }, 1000);

    // Stop the timer when scan ends
    const stopTimer = () => { stopped = true; clearInterval(timer); };
    es.addEventListener("scan.complete", stopTimer);
    es.addEventListener("scan.error", stopTimer);

    return () => {
      es.close();
      clearInterval(timer);
    };
  }, [scanId]);

  return { ...state, reset };
}
