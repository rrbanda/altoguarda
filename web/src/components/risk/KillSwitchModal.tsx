"use client";

import { AlertTriangle, Power } from "lucide-react";

interface Props {
  active: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function KillSwitchModal({ active, onConfirm, onClose }: Props) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,0.5)",
        backdropFilter: "blur(4px)",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: "0.75rem",
          padding: "1.5rem",
          maxWidth: 400,
          width: "90%",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
          {active ? (
            <Power className="h-6 w-6" style={{ color: "var(--color-profit-raw, #10b981)" }} />
          ) : (
            <AlertTriangle className="h-6 w-6" style={{ color: "var(--color-loss-raw, #ef4444)" }} />
          )}
          <h2 style={{ fontSize: "1.125rem", fontWeight: 700 }}>
            {active ? "Deactivate Kill Switch" : "Activate Kill Switch"}
          </h2>
        </div>

        <p style={{ fontSize: "0.875rem", color: "var(--text-muted)", marginBottom: "1.5rem", lineHeight: 1.5 }}>
          {active
            ? "This will re-enable trading. The system will resume normal operations."
            : "This will immediately cancel all open entry orders and prevent new proposals. Existing stop-loss orders will be preserved."}
        </p>

        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "0.5rem 1rem",
              fontSize: "0.8125rem",
              fontWeight: 500,
              borderRadius: "0.5rem",
              border: "1px solid var(--border)",
              background: "transparent",
              color: "var(--foreground)",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              padding: "0.5rem 1rem",
              fontSize: "0.8125rem",
              fontWeight: 600,
              borderRadius: "0.5rem",
              border: "none",
              background: active ? "var(--color-profit-raw, #10b981)" : "var(--color-loss-raw, #ef4444)",
              color: "white",
              cursor: "pointer",
            }}
          >
            {active ? "Deactivate" : "Activate Kill Switch"}
          </button>
        </div>
      </div>
    </div>
  );
}
