"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";

export function ShareButton({ runId }: { runId: string }) {
  const [state, setState] = useState<"idle" | "loading" | "copied">("idle");

  async function handleShare() {
    setState("loading");
    try {
      const res = await fetch(`/api/analysis/runs/${runId}/share`, {
        method: "POST",
      });
      if (!res.ok) {
        setState("idle");
        return;
      }
      const data = await res.json();
      const url = `${window.location.origin}${data.shareUrl}`;
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("idle");
    }
  }

  return (
    <button
      onClick={handleShare}
      disabled={state === "loading"}
      className="inline-flex items-center gap-1.5 rounded-md border border-border/50 bg-card px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
    >
      {state === "copied" ? (
        <>
          <Check className="h-3.5 w-3.5 text-profit" />
          Copied
        </>
      ) : (
        <>
          <Share2 className="h-3.5 w-3.5" />
          Share
        </>
      )}
    </button>
  );
}
