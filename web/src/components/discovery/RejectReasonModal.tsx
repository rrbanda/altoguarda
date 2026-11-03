"use client";

import { useState } from "react";
import { X } from "lucide-react";

interface RejectReasonModalProps {
  symbol: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export function RejectReasonModal({ symbol, onCancel, onConfirm }: RejectReasonModalProps) {
  const [reason, setReason] = useState("");

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-4 shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Reject {symbol}</h3>
          <button type="button" onClick={onCancel} className="rounded-lg p-1 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mb-2 text-xs text-muted-foreground">
          Optional reason — stored for learning and pipeline history.
        </p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          placeholder="e.g. Distribution volume, thesis broken, earnings too close…"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(reason.trim() || "Rejected by trader")}
            className="rounded-lg bg-loss/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-loss"
          >
            Reject
          </button>
        </div>
      </div>
    </div>
  );
}
