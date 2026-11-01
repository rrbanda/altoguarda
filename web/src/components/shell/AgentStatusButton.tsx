"use client";

import { useEffect, useRef, useState } from "react";

interface AgentStatus {
  online: boolean;
  overall: "ok" | "degraded" | "offline";
  gatewayState: string | null;
  activeSessions: number;
  activeAgents: number;
  components: {
    gateway: { status: string; state: string } | null;
    platforms: { configured: number; connected: number } | null;
    storage: { status: string } | null;
  };
  memory: { percent: number; pressure: string } | null;
  disk: { percent: number; pressure: string } | null;
}

const POLL_INTERVAL_MS = 30_000;

export function AgentStatusButton() {
  const [status, setStatus] = useState<AgentStatus | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const res = await fetch("/api/agent-status");
        if (res.ok && active) setStatus(await res.json());
      } catch {
        /* swallow */
      }
    }
    poll();
    const id = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const dot = dotColor(status);

  return (
    <div ref={ref} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        aria-label="Agent status"
      >
        <span
          className={`inline-block h-[7px] w-[7px] rounded-full ${dot}`}
        />
        <span className="hidden sm:inline">Agent</span>
      </button>

      {open && status && <StatusPopover status={status} />}
    </div>
  );
}

function StatusPopover({ status }: { status: AgentStatus }) {
  return (
    <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-border/60 bg-card/95 p-4 shadow-xl backdrop-blur-xl">
      <div className="flex items-center gap-2">
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full ${dotColor(status)}`}
        />
        <span className="text-sm font-semibold text-foreground">
          {status.overall === "ok"
            ? "Online"
            : status.overall === "degraded"
              ? "Degraded"
              : "Offline"}
        </span>
      </div>

      <div className="my-3 border-t border-border/40" />

      <div className="space-y-2.5">
        <StatusRow
          label="Gateway"
          value={
            status.gatewayState
              ? status.gatewayState.charAt(0).toUpperCase() +
                status.gatewayState.slice(1)
              : "Unknown"
          }
          ok={status.components.gateway?.status === "ok"}
        />
        {status.components.platforms && (
          <StatusRow
            label="Platforms"
            value={`${status.components.platforms.connected}/${status.components.platforms.configured} connected`}
            ok={
              status.components.platforms.connected ===
              status.components.platforms.configured
            }
          />
        )}
        {status.components.storage && (
          <StatusRow
            label="Storage"
            value={
              status.components.storage.status === "ok"
                ? "Healthy"
                : "Degraded"
            }
            ok={status.components.storage.status === "ok"}
          />
        )}
        {status.activeSessions > 0 && (
          <StatusRow
            label="Live sessions"
            value={String(status.activeSessions)}
          />
        )}
        {status.activeAgents > 0 && (
          <StatusRow
            label="Active agents"
            value={String(status.activeAgents)}
          />
        )}
        {status.memory && (
          <StatusRow
            label="Memory"
            value={`${status.memory.percent.toFixed(0)}%`}
            ok={
              status.memory.pressure === "none" ||
              status.memory.pressure === "low"
            }
          />
        )}
        {status.disk && (
          <StatusRow
            label="Disk"
            value={`${status.disk.percent.toFixed(0)}%`}
            ok={
              status.disk.pressure === "none" ||
              status.disk.pressure === "low"
            }
          />
        )}
      </div>
    </div>
  );
}

function StatusRow({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok?: boolean;
}) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1.5 text-foreground/80">
        {ok !== undefined && (
          <span
            className={`inline-block h-1.5 w-1.5 rounded-full ${ok ? "bg-profit" : "bg-amber-400"}`}
          />
        )}
        {value}
      </span>
    </div>
  );
}

function dotColor(status: AgentStatus | null): string {
  if (!status) return "bg-muted-foreground/40";
  if (status.overall === "ok") return "bg-profit";
  if (status.overall === "degraded") return "bg-amber-400";
  return "bg-loss";
}
