"use client";

import { useState } from "react";
import {
  Eye,
  ListX,
  AlertTriangle,
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  Bot,
  UserRound,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton, TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/DropdownMenu";
import {
  useWatchlist,
  useAddToWatchlist,
  useUpdateWatchlistItem,
  useRemoveWatchlistItem,
} from "@/lib/hooks/use-watchlist";
import type {
  WatchlistItem,
  WatchlistItemStatus,
  WatchlistSource,
  SetupType,
} from "@/types/trading";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

/* ── DB → UI mapper ─────────────────────────────────────────────── */

interface DbWatchlistItem {
  id: number;
  symbol: string;
  companyName: string;
  setupType?: string;
  buyPoint: string | null;
  alertPrice: string | null;
  currentPrice: string | null;
  distancePct: string | null;
  notes?: string;
  addedAt: string;
  expiresAt?: string;
  status: string;
  source?: string;
  discoverCandidateId?: number;
}

function mapDbWatchlistItem(item: DbWatchlistItem): WatchlistItem {
  return {
    id: item.id,
    symbol: item.symbol,
    companyName: item.companyName,
    setupType: item.setupType as SetupType | undefined,
    buyPoint: item.buyPoint != null ? parseFloat(item.buyPoint) : undefined,
    alertPrice:
      item.alertPrice != null ? parseFloat(item.alertPrice) : undefined,
    currentPrice:
      item.currentPrice != null ? parseFloat(item.currentPrice) : 0,
    distancePct: item.distancePct != null ? parseFloat(item.distancePct) : 0,
    notes: item.notes,
    addedAt: item.addedAt,
    expiresAt: item.expiresAt,
    status: item.status as WatchlistItemStatus,
    source: (item.source as WatchlistSource) ?? "MANUAL",
    discoverCandidateId: item.discoverCandidateId,
  };
}

/* ── Helpers ─────────────────────────────────────────────────────── */

function setupBadgeColor(setup: SetupType): string {
  switch (setup) {
    case "VCP":
      return "bg-accent/10 text-accent";
    case "PULLBACK":
      return "bg-regime-moderate/10 text-regime-moderate";
    case "BREAKOUT":
      return "bg-profit/10 text-profit";
    case "PEAD":
      return "bg-regime-cautious/10 text-regime-cautious";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function statusBadge(status: WatchlistItemStatus) {
  const base = "rounded-md px-2 py-0.5 text-xs font-semibold";
  switch (status) {
    case "MONITORING":
      return (
        <span className={cn(base, "bg-muted text-muted-foreground")}>
          MONITORING
        </span>
      );
    case "APPROACHING":
      return (
        <span
          className={cn(base, "bg-regime-moderate/10 text-regime-moderate")}
        >
          APPROACHING
        </span>
      );
    case "IN_ZONE":
      return (
        <span className={cn(base, "bg-profit/10 text-profit animate-pulse")}>
          IN ZONE
        </span>
      );
    case "TRIGGERED":
      return (
        <span className={cn(base, "bg-accent/10 text-accent")}>TRIGGERED</span>
      );
    case "EXPIRED":
      return (
        <span className={cn(base, "bg-loss/10 text-loss")}>EXPIRED</span>
      );
    case "REMOVED":
      return (
        <span
          className={cn(base, "bg-muted text-muted-foreground line-through")}
        >
          REMOVED
        </span>
      );
    default:
      return (
        <span className={cn(base, "bg-muted text-muted-foreground")}>
          {status}
        </span>
      );
  }
}

function distanceColor(pct: number): string {
  if (pct < 2) return "text-profit";
  if (pct < 5) return "text-regime-moderate";
  return "text-muted-foreground";
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

const SETUP_TYPES = ["VCP", "PULLBACK", "BREAKOUT", "PEAD"] as const;

/* ── Add / Edit Dialog ────────────────────────────────────────────── */

interface WatchlistFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: WatchlistItem;
  onSubmit: (data: {
    symbol?: string;
    id?: number;
    buyPoint?: number;
    alertPrice?: number;
    setupType?: string;
    notes?: string;
  }) => void;
  isMutating: boolean;
}

function WatchlistFormDialog({
  open,
  onOpenChange,
  initial,
  onSubmit,
  isMutating,
}: WatchlistFormProps) {
  const isEdit = !!initial;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const symbol = fd.get("symbol") as string;
    const buyPoint = fd.get("buyPoint") as string;
    const alertPrice = fd.get("alertPrice") as string;
    const setupType = fd.get("setupType") as string;
    const notes = fd.get("notes") as string;

    onSubmit({
      ...(isEdit ? { id: initial.id } : { symbol: symbol.toUpperCase() }),
      buyPoint: buyPoint ? parseFloat(buyPoint) : undefined,
      alertPrice: alertPrice ? parseFloat(alertPrice) : undefined,
      setupType: setupType || undefined,
      notes: notes || undefined,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `Edit ${initial.symbol}` : "Add to Watchlist"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!isEdit && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Symbol *
              </label>
              <input
                name="symbol"
                required
                autoFocus
                placeholder="AAPL"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm uppercase placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Buy Point
              </label>
              <input
                name="buyPoint"
                type="number"
                step="0.01"
                defaultValue={initial?.buyPoint ?? ""}
                placeholder="0.00"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Alert Price
              </label>
              <input
                name="alertPrice"
                type="number"
                step="0.01"
                defaultValue={initial?.alertPrice ?? ""}
                placeholder="0.00"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Setup Type
            </label>
            <select
              name="setupType"
              defaultValue={initial?.setupType ?? ""}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
            >
              <option value="">None</option>
              {SETUP_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Notes
            </label>
            <textarea
              name="notes"
              rows={2}
              defaultValue={initial?.notes ?? ""}
              placeholder="Optional notes..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <DialogClose asChild>
              <button
                type="button"
                className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted/60 transition-colors"
              >
                Cancel
              </button>
            </DialogClose>
            <button
              type="submit"
              disabled={isMutating}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent/90 transition-colors disabled:opacity-50"
            >
              {isMutating ? "Saving..." : isEdit ? "Save" : "Add"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ── Page ─────────────────────────────────────────────────────────── */

export default function WatchlistPage() {
  const { data: rsData } = useRegimeStrategy();
  const preferredSetups = rsData?.preferredSetupTypes;
  const { data, error, isLoading, mutate } = useWatchlist();
  const addMutation = useAddToWatchlist();
  const updateMutation = useUpdateWatchlistItem();
  const removeMutation = useRemoveWatchlistItem();

  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState<WatchlistItem | null>(null);

  const watchlistItems: WatchlistItem[] = (data?.watchlist ?? []).map((item) =>
    mapDbWatchlistItem(item as unknown as DbWatchlistItem)
  );

  async function handleAdd(formData: Record<string, unknown>) {
    await addMutation.trigger(
      formData as Parameters<typeof addMutation.trigger>[0]
    );
    setAddOpen(false);
    mutate();
  }

  async function handleEdit(formData: { id?: number; [k: string]: unknown }) {
    if (!formData.id) return;
    await updateMutation.trigger(
      formData as Parameters<typeof updateMutation.trigger>[0]
    );
    setEditItem(null);
    mutate();
  }

  async function handleRemove(id: number) {
    await removeMutation.trigger({ id });
    mutate();
  }

  /* ── Loading ──────────────────────────────────────────────── */

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div>
            <Skeleton className="h-8 w-36" />
            <Skeleton className="mt-1 h-4 w-20" />
          </div>
          <Skeleton className="ml-auto h-7 w-28 rounded-md" />
        </div>
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  {HEADER_COLS.map((h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <TableRowSkeleton cols={HEADER_COLS.length} />
                <TableRowSkeleton cols={HEADER_COLS.length} />
                <TableRowSkeleton cols={HEADER_COLS.length} />
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  /* ── Error ────────────────────────────────────────────────── */

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Watchlist</h1>
        <EmptyState
          icon={AlertTriangle}
          title="Failed to load watchlist"
          description={
            error.message ?? "An unexpected error occurred. Please try again."
          }
        />
      </div>
    );
  }

  /* ── Empty ────────────────────────────────────────────────── */

  if (watchlistItems.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold">Watchlist</h1>
            <p className="text-sm text-muted-foreground">0 items</p>
          </div>
          <button
            onClick={() => setAddOpen(true)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground hover:bg-accent/90 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Symbol
          </button>
        </div>
        <EmptyState
          icon={ListX}
          title="Your watchlist is empty"
          description="Your agent scans the market daily and automatically adds promising setups here when they approach their buy points. You can also add symbols manually with the button above."
          actionLabel="View Discovery"
          actionHref="/discover"
          mood="info"
        />
        <WatchlistFormDialog
          open={addOpen}
          onOpenChange={setAddOpen}
          onSubmit={handleAdd}
          isMutating={addMutation.isMutating}
        />
      </div>
    );
  }

  /* ── Data ──────────────────────────────────────────────────── */

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">Watchlist</h1>
          <p className="text-sm text-muted-foreground">
            {watchlistItems.length} item
            {watchlistItems.length !== 1 ? "s" : ""}
          </p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          <Eye className="h-3.5 w-3.5" />
          Monitoring
        </span>
        <button
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground hover:bg-accent/90 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      {/* Table */}
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                {HEADER_COLS.map((h) => (
                  <th
                    key={h}
                    className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted-foreground"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {watchlistItems.map((item) => (
                <tr
                  key={item.id}
                  className={cn(
                    "border-b border-border transition-colors hover:bg-muted/30",
                    item.status === "IN_ZONE" && "bg-profit/[0.04]"
                  )}
                >
                  {/* Symbol + company + source */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div>
                        <span className="font-bold">{item.symbol}</span>
                        <div className="text-xs text-muted-foreground">
                          {item.companyName}
                        </div>
                      </div>
                      {item.source === "AGENT_SCAN" ? (
                        <span
                          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium bg-accent/10 text-accent"
                          title="Auto-added by agent scan"
                        >
                          <Bot className="h-3 w-3" />
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground"
                          title="Manually added"
                        >
                          <UserRound className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Setup */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {item.setupType ? (
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 text-xs font-semibold",
                            setupBadgeColor(item.setupType)
                          )}
                        >
                          {item.setupType}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">&ndash;</span>
                      )}
                      {preferredSetups && item.setupType && !preferredSetups.includes(item.setupType) && (
                        <span className="rounded px-1 py-0 text-[8px] font-medium bg-amber-500/10 text-amber-500">
                          Off-strategy
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Price */}
                  <td className="px-4 py-3 tabular-nums">
                    {formatCurrency(item.currentPrice)}
                  </td>

                  {/* Buy point */}
                  <td className="px-4 py-3 tabular-nums">
                    {item.buyPoint != null
                      ? formatCurrency(item.buyPoint)
                      : "–"}
                  </td>

                  {/* Distance */}
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "tabular-nums font-medium",
                        distanceColor(item.distancePct)
                      )}
                    >
                      {item.distancePct.toFixed(1)}%
                    </span>
                  </td>

                  {/* Alert price */}
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    {item.alertPrice != null
                      ? formatCurrency(item.alertPrice)
                      : "–"}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">{statusBadge(item.status)}</td>

                  {/* Notes */}
                  <td className="max-w-[180px] truncate px-4 py-3 text-xs text-muted-foreground">
                    {item.notes ?? "–"}
                  </td>

                  {/* Added */}
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                    {formatDate(item.addedAt)}
                  </td>

                  {/* Actions */}
                  <td className="px-2 py-3">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="rounded-md p-1 text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors">
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => setEditItem(item)}
                        >
                          <Pencil className="h-4 w-4 text-muted-foreground" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => handleRemove(item.id)}
                          className="text-loss focus:text-loss"
                        >
                          <Trash2 className="h-4 w-4" />
                          Remove
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add dialog */}
      <WatchlistFormDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={handleAdd}
        isMutating={addMutation.isMutating}
      />

      {/* Edit dialog */}
      {editItem && (
        <WatchlistFormDialog
          open={true}
          onOpenChange={(open) => {
            if (!open) setEditItem(null);
          }}
          initial={editItem}
          onSubmit={handleEdit}
          isMutating={updateMutation.isMutating}
        />
      )}
    </div>
  );
}

const HEADER_COLS = [
  "Symbol",
  "Setup",
  "Price",
  "Buy Point",
  "Distance",
  "Alert",
  "Status",
  "Notes",
  "Added",
  "",
];
