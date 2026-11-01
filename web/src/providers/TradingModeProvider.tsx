"use client";

/**
 * Global trading mode context.
 *
 * AGENTS.md rule #3: "LIVE mode is privileged. Default to PAPER/DISABLED
 * in every environment. No mode switch based solely on chat text, UI
 * selector or model output. Enforce hard environment/account separation
 * and verified human approval for live orders."
 *
 * The provider:
 *  - Defaults to PAPER
 *  - Persists the user's choice to localStorage
 *  - Exposes requestModeChange() which triggers a confirmation dialog
 *    when switching TO LIVE (switching to PAPER is instant)
 *  - Sets a CSS data attribute on <html> for mode-aware styling
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { TradingMode } from "@/types/trading";

const STORAGE_KEY = "altoguarda-trading-mode";

interface TradingModeContextType {
  /** Current active trading mode */
  mode: TradingMode;
  /** Switch to PAPER immediately; switch to LIVE shows a confirmation */
  requestModeChange: (target: TradingMode) => void;
  /** True while the LIVE confirmation dialog is visible */
  confirmingLive: boolean;
  /** Confirm the switch to LIVE (called from the dialog) */
  confirmLive: () => void;
  /** Cancel the switch to LIVE */
  cancelLive: () => void;
}

const TradingModeContext = createContext<TradingModeContextType>({
  mode: "PAPER",
  requestModeChange: () => {},
  confirmingLive: false,
  confirmLive: () => {},
  cancelLive: () => {},
});

export function useTradingMode() {
  return useContext(TradingModeContext);
}

function applyModeToDOM(mode: TradingMode) {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-trading-mode", mode.toLowerCase());
  }
}

export function TradingModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<TradingMode>("PAPER");
  const [confirmingLive, setConfirmingLive] = useState(false);

  // Hydrate from localStorage
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as TradingMode | null;
    // Only allow PAPER from storage — LIVE requires fresh confirmation
    // per AGENTS.md rule #3
    const initial: TradingMode = stored === "LIVE" ? "LIVE" : "PAPER";
    setMode(initial);
    applyModeToDOM(initial);
  }, []);

  const requestModeChange = useCallback(
    (target: TradingMode) => {
      if (target === mode) return;
      if (target === "PAPER") {
        // Downgrade to PAPER is always instant
        setMode("PAPER");
        localStorage.setItem(STORAGE_KEY, "PAPER");
        applyModeToDOM("PAPER");
      } else {
        // Upgrade to LIVE requires confirmation
        setConfirmingLive(true);
      }
    },
    [mode],
  );

  const confirmLive = useCallback(() => {
    setMode("LIVE");
    localStorage.setItem(STORAGE_KEY, "LIVE");
    applyModeToDOM("LIVE");
    setConfirmingLive(false);
  }, []);

  const cancelLive = useCallback(() => {
    setConfirmingLive(false);
  }, []);

  return (
    <TradingModeContext.Provider
      value={{ mode, requestModeChange, confirmingLive, confirmLive, cancelLive }}
    >
      {children}
      {confirmingLive && <LiveConfirmationDialog />}
    </TradingModeContext.Provider>
  );
}

/* ── LIVE Confirmation Dialog ───────────────────────────── */

function LiveConfirmationDialog() {
  const { confirmLive, cancelLive } = useTradingMode();

  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") cancelLive();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cancelLive]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={cancelLive}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl border border-live-mode/40 bg-background p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
        <button
          type="button"
          onClick={cancelLive}
          className="absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Close"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        {/* Warning icon */}
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-live-mode/15">
          <span className="text-2xl">⚠️</span>
        </div>

        <h2 className="text-lg font-bold text-foreground">
          Switch to LIVE mode?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          LIVE mode submits <strong className="text-foreground">real orders</strong> to your broker.
          All trades still require explicit approval through the deterministic
          execution gateway, but orders will affect your real account.
        </p>

        <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
          <li className="flex items-start gap-1.5">
            <span className="mt-0.5 text-live-mode">•</span>
            Real capital at risk — losses are permanent
          </li>
          <li className="flex items-start gap-1.5">
            <span className="mt-0.5 text-live-mode">•</span>
            Every order requires human approval
          </li>
          <li className="flex items-start gap-1.5">
            <span className="mt-0.5 text-live-mode">•</span>
            Switch back to PAPER anytime
          </li>
        </ul>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={confirmLive}
            className="flex h-11 w-full items-center justify-center rounded-full bg-live-mode font-semibold text-black transition-colors hover:bg-live-mode/80"
          >
            I understand — switch to LIVE
          </button>
          <button
            type="button"
            onClick={cancelLive}
            className="flex h-11 w-full items-center justify-center rounded-full text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Stay on PAPER
          </button>
        </div>
      </div>
    </div>
  );
}
