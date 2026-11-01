"use client";

import { useState, useEffect, useCallback } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { cn } from "@/lib/utils";
import {
  ShieldCheck,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  XCircle,
  Loader2,
  FileText,
  ClipboardList,
  ShieldAlert as Shield,
  AlertTriangle,
  Wallet,
  Settings,
  Bot,
  RefreshCw,
} from "lucide-react";

/* ── Types ──────────────────────────────────────────────────── */

interface AuditEvent {
  id: number;
  eventId: string;
  eventType: string;
  timestamp: string;
  payload: Record<string, unknown>;
  prevHash: string;
  eventHash: string;
  source: string;
}

interface AuditResponse {
  events: AuditEvent[];
  limit: number;
  offset: number;
}

interface VerifyResponse {
  valid: boolean;
  checked: number;
  brokenAt?: number;
}

/* ── Event type config ──────────────────────────────────────── */

const EVENT_TYPES = [
  { value: "", label: "All Events" },
  { value: "order.submitted", label: "Order Submitted" },
  { value: "order.filled", label: "Order Filled" },
  { value: "order.cancelled", label: "Order Cancelled" },
  { value: "order.rejected", label: "Order Rejected" },
  { value: "proposal.created", label: "Proposal Created" },
  { value: "proposal.approved", label: "Proposal Approved" },
  { value: "proposal.rejected", label: "Proposal Rejected" },
  { value: "stop.trailed", label: "Stop Trailed" },
  { value: "reconciliation.run", label: "Reconciliation" },
  { value: "reconciliation.critical", label: "Reconciliation Critical" },
  { value: "config.changed", label: "Config Changed" },
  { value: "kill_switch.activated", label: "Kill Switch" },
  { value: "mode.changed", label: "Mode Changed" },
] as const;

function eventIcon(type: string) {
  if (type.startsWith("order.")) return ClipboardList;
  if (type.startsWith("proposal.")) return FileText;
  if (type.startsWith("stop.")) return Shield;
  if (type.startsWith("reconciliation.")) return RefreshCw;
  if (type.startsWith("kill_switch")) return AlertTriangle;
  if (type.startsWith("config.")) return Settings;
  if (type.startsWith("mode.")) return Settings;
  return Bot;
}

function eventColor(type: string): string {
  if (type.includes("rejected") || type.includes("critical") || type.includes("kill_switch"))
    return "text-red-500 bg-red-500/10";
  if (type.includes("approved") || type.includes("filled"))
    return "text-green-500 bg-green-500/10";
  if (type.includes("cancelled") || type.includes("expired"))
    return "text-amber-500 bg-amber-500/10";
  return "text-accent bg-accent/10";
}

function formatEventType(type: string): string {
  return type
    .split(".")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" → ");
}

function truncateHash(hash: string): string {
  return hash.length > 12 ? `${hash.slice(0, 8)}…${hash.slice(-4)}` : hash;
}

/* ── Payload renderer ──────────────────────────────────────── */

function PayloadView({ payload }: { payload: Record<string, unknown> }) {
  const entries = Object.entries(payload).filter(
    ([k]) => !k.startsWith("_") && k !== "prevHash"
  );

  if (entries.length === 0) {
    return <span className="text-muted-foreground italic">Empty payload</span>;
  }

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
      {entries.slice(0, 12).map(([key, val]) => (
        <div key={key} className="contents">
          <span className="text-muted-foreground font-mono">{key}</span>
          <span className="font-mono text-foreground truncate max-w-[400px]">
            {typeof val === "object" ? JSON.stringify(val) : String(val)}
          </span>
        </div>
      ))}
      {entries.length > 12 && (
        <span className="col-span-2 text-muted-foreground">
          +{entries.length - 12} more fields
        </span>
      )}
    </div>
  );
}

/* ── Page ──────────────────────────────────────────────────── */

const PAGE_SIZE = 50;

export default function AuditPage() {
  const [eventType, setEventType] = useState("");
  const [offset, setOffset] = useState(0);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyResponse | null>(null);
  const [verifying, setVerifying] = useState(false);

  const params = new URLSearchParams();
  if (eventType) params.set("type", eventType);
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String(offset));

  const { data, error, isLoading } = useSWR<AuditResponse>(
    `/api/audit?${params.toString()}`,
    fetcher,
    { refreshInterval: 30_000 }
  );

  const events = data?.events ?? [];
  const hasMore = events.length === PAGE_SIZE;

  const handleVerify = useCallback(async () => {
    setVerifying(true);
    try {
      const resp = await fetch("/api/audit?verify=true");
      const result = await resp.json();
      setVerifyResult(result);
    } catch {
      setVerifyResult({ valid: false, checked: 0 });
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    setOffset(0);
  }, [eventType]);

  /* ── Loading ──────────────────────────────────────────── */

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-32 rounded-lg" />
          <Skeleton className="h-9 w-32 rounded-lg" />
        </div>
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Audit Trail</h1>
          <p className="text-sm text-muted-foreground">
            Immutable hash-chained log of all trading system events
          </p>
        </div>
        <button
          onClick={handleVerify}
          disabled={verifying}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all shadow-[var(--shadow-sm)]",
            verifying
              ? "bg-muted text-muted-foreground cursor-not-allowed"
              : "bg-accent text-accent-foreground hover:shadow-[var(--shadow-md)] hover:brightness-110 active:scale-[0.98]"
          )}
        >
          {verifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying…
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" />
              Verify Chain
            </>
          )}
        </button>
      </div>

      {/* Verification result */}
      {verifyResult && (
        <Card
          className={cn(
            "flex items-center gap-3 px-4 py-3",
            verifyResult.valid
              ? "border-green-500/30 bg-green-500/[0.06]"
              : "border-red-500/30 bg-red-500/[0.06]"
          )}
          noHover
        >
          {verifyResult.valid ? (
            <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
          ) : (
            <XCircle className="h-5 w-5 text-red-500 shrink-0" />
          )}
          <div>
            <p className="text-sm font-medium">
              {verifyResult.valid
                ? `Hash chain verified — ${verifyResult.checked} events checked`
                : `Chain integrity BROKEN at event #${verifyResult.brokenAt}`}
            </p>
            <p className="text-xs text-muted-foreground">
              {verifyResult.valid
                ? "All event hashes are consistent. No tampering detected."
                : "The hash chain has been broken. This indicates potential tampering or data corruption."}
            </p>
          </div>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="h-9 rounded-lg border border-border bg-card pl-9 pr-8 text-sm appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent/50"
          >
            {EVENT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <span className="text-xs text-muted-foreground">
          {events.length > 0
            ? `Showing ${offset + 1}–${offset + events.length}`
            : "No events"}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            disabled={offset === 0}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted transition-colors disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => setOffset((o) => o + PAGE_SIZE)}
            disabled={!hasMore}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted transition-colors disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <EmptyState
          icon={ShieldAlert}
          title="Failed to load audit trail"
          description={error.message || "An error occurred."}
        />
      )}

      {/* Empty */}
      {!error && events.length === 0 && (
        <EmptyState
          icon={Wallet}
          title="No audit events yet"
          description="Audit events are recorded when orders are submitted, proposals approved, stops trailed, or reconciliation runs. Events will appear here as the system operates."
          mood="info"
        />
      )}

      {/* Events list */}
      {events.length > 0 && (
        <div className="space-y-2">
          {events.map((event) => {
            const Icon = eventIcon(event.eventType);
            const color = eventColor(event.eventType);
            const isExpanded = expandedId === event.id;
            const symbol =
              (event.payload?.symbol as string) ??
              (event.payload?.ticker as string) ??
              null;

            return (
              <Card
                key={event.id}
                className={cn(
                  "p-0 overflow-hidden cursor-pointer transition-all",
                  isExpanded && "ring-1 ring-accent/30"
                )}
                noHover
              >
                <div
                  className="flex items-center gap-3 px-4 py-3"
                  onClick={() =>
                    setExpandedId(isExpanded ? null : event.id)
                  }
                >
                  {/* Icon */}
                  <div
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg shrink-0",
                      color
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>

                  {/* Event info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">
                        {formatEventType(event.eventType)}
                      </span>
                      {symbol && (
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold">
                          {symbol}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>Source: {event.source}</span>
                      <span>·</span>
                      <span className="font-mono">
                        #{event.id}
                      </span>
                    </div>
                  </div>

                  {/* Timestamp + hash */}
                  <div className="text-right shrink-0">
                    <TimeAgo
                      timestamp={event.timestamp}
                      className="text-xs text-muted-foreground"
                    />
                    <div className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">
                      {truncateHash(event.eventHash)}
                    </div>
                  </div>
                </div>

                {/* Expanded payload */}
                {isExpanded && (
                  <div className="border-t border-border bg-muted/20 px-4 py-3 animate-fade-up">
                    <div className="mb-2 flex items-center gap-4 text-[10px] font-mono text-muted-foreground">
                      <span>
                        Event:{" "}
                        <span className="text-foreground/70">
                          {event.eventId}
                        </span>
                      </span>
                      <span>
                        Hash:{" "}
                        <span className="text-foreground/70">
                          {event.eventHash}
                        </span>
                      </span>
                    </div>
                    <div className="mb-2 text-[10px] font-mono text-muted-foreground">
                      Prev:{" "}
                      <span className="text-foreground/70">
                        {event.prevHash}
                      </span>
                    </div>
                    <PayloadView payload={event.payload as Record<string, unknown>} />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
