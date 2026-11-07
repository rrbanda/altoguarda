"use client";

import { useState, useMemo } from "react";
import { cn, formatCurrency } from "@/lib/utils";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ClipboardList, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useOrders } from "@/lib/hooks/use-orders";


import type { Order, BracketRole, OrderStatus, ManagedBy, Broker, TradingMode, OrderSide, OrderType, TimeInForce } from "@/types/trading";

const FILTER_TABS = ["All", "Active", "Filled", "Cancelled"] as const;

function num(v: unknown): number | undefined {
  if (v == null) return undefined;
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = parseFloat(v);
    return Number.isNaN(n) ? undefined : n;
  }
  return undefined;
}

function statusBadgeColor(status: OrderStatus): string {
  switch (status) {
    case "FILLED":
      return "bg-profit/10 text-profit";
    case "ACKNOWLEDGED":
    case "SUBMITTED":
      return "bg-blue-500/10 text-blue-500";
    case "PENDING_NEW":
    case "PARTIALLY_FILLED":
      return "bg-amber-500/10 text-amber-500";
    case "REJECTED":
    case "CANCELLED":
    case "FAILED":
      return "bg-loss/10 text-loss";
    case "EXPIRED":
      return "bg-muted text-muted-foreground";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function bracketLabel(role?: BracketRole): string {
  switch (role) {
    case "ENTRY":
      return "ENTRY";
    case "STOP_LOSS":
      return "STOP LOSS";
    case "TAKE_PROFIT":
      return "TAKE PROFIT";
    default:
      return "";
  }
}

function displayPrice(order: Order): string {
  if (order.avgFillPrice) return formatCurrency(order.avgFillPrice);
  if (order.limitPrice) return formatCurrency(order.limitPrice);
  if (order.stopPrice) return formatCurrency(order.stopPrice);
  return "MKT";
}

function groupOrdersByBracket(orders: Order[]): Order[][] {
  const groups: Order[][] = [];
  const parentMap = new Map<number, Order[]>();

  for (const order of orders) {
    if (!order.parentOrderId) {
      if (!parentMap.has(order.id)) {
        parentMap.set(order.id, [order]);
      } else {
        parentMap.get(order.id)!.unshift(order);
      }
    } else {
      const existing = parentMap.get(order.parentOrderId);
      if (existing) {
        existing.push(order);
      } else {
        parentMap.set(order.parentOrderId, [order]);
      }
    }
  }

  for (const [, group] of parentMap) {
    groups.push(group);
  }

  return groups;
}

const ACTIVE_STATUSES: OrderStatus[] = [
  "PENDING_NEW",
  "SUBMITTED",
  "ACKNOWLEDGED",
  "PARTIALLY_FILLED",
];

function filterOrders(orders: Order[], tab: string): Order[] {
  switch (tab) {
    case "Active":
      return orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
    case "Filled":
      return orders.filter((o) => o.status === "FILLED");
    case "Cancelled":
      return orders.filter((o) =>
        o.status === "CANCELLED" || o.status === "REJECTED" || o.status === "EXPIRED" || o.status === "FAILED"
      );
    default:
      return orders;
  }
}

function OrderRow({
  order,
  isChild,
}: {
  order: Order;
  isChild: boolean;
}) {
  return (
    <tr
      className={cn(
        "border-b border-border table-row-hover",
        isChild && "bg-muted/[0.05]"
      )}
    >
      {/* Symbol */}
      <td className="px-4 py-3">
        <div className={cn("flex items-center gap-2", isChild && "pl-4")}>
          {isChild && (
            <span className="inline-block h-4 w-px bg-border" />
          )}
          <span className={cn("font-medium", !isChild && "font-semibold")}>
            {order.symbol}
          </span>
        </div>
      </td>

      {/* Side */}
      <td className="px-4 py-3">
        <span
          className={cn(
            "text-sm font-semibold",
            order.side === "BUY" ? "text-profit" : "text-loss"
          )}
        >
          {order.side}
        </span>
      </td>

      {/* Type */}
      <td className="px-4 py-3 text-sm">{order.orderType}</td>

      {/* Qty */}
      <td className="px-4 py-3 text-sm tabular-nums">
        {order.filledQty}/{order.quantity}
      </td>

      {/* Price */}
      <td className="px-4 py-3 text-sm tabular-nums">
        {displayPrice(order)}
      </td>

      {/* Status */}
      <td className="px-4 py-3">
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-xs font-semibold",
            statusBadgeColor(order.status)
          )}
        >
          {order.status.replace("_", " ")}
        </span>
      </td>

      {/* Bracket Role */}
      <td className="px-4 py-3">
        {order.bracketRole && (
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            {bracketLabel(order.bracketRole)}
          </span>
        )}
      </td>

      {/* Managed By */}
      <td className="px-4 py-3">
        <span
          className={cn(
            "rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium",
            order.managedBy === "altoguarda"
              ? "text-accent"
              : "text-muted-foreground"
          )}
        >
          {order.managedBy === "altoguarda" ? "RB" : "User"}
        </span>
      </td>

      {/* Time */}
      <td className="px-4 py-3 text-sm text-muted-foreground">
        <TimeAgo timestamp={order.filledAt ?? order.createdAt} />
      </td>

      {/* Action */}
      <td className="px-2 py-3">
        {order.status === "FILLED" && order.bracketRole === "ENTRY" && (
          <Link
            href={`/positions?symbol=${order.symbol}`}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-accent hover:bg-accent/10 transition-colors"
            title="View position"
          >
            Position <ArrowRight className="h-3 w-3" />
          </Link>
        )}
      </td>
    </tr>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapDbOrder(raw: any): Order {
  return {
    id: raw.id,
    clientOrderId: raw.clientOrderId ?? "",
    brokerOrderId: raw.brokerOrderId ?? undefined,
    proposalId: raw.proposalId ?? undefined,
    symbol: raw.symbol ?? "",
    side: (raw.side ?? "BUY") as OrderSide,
    orderType: (raw.orderType ?? "MARKET") as OrderType,
    quantity: typeof raw.quantity === "string" ? parseInt(raw.quantity, 10) : (raw.quantity ?? 0),
    filledQty: typeof raw.filledQty === "string" ? parseInt(raw.filledQty, 10) : (raw.filledQty ?? 0),
    limitPrice: num(raw.limitPrice),
    stopPrice: num(raw.stopPrice),
    avgFillPrice: num(raw.avgFillPrice),
    timeInForce: (raw.timeInForce ?? "DAY") as TimeInForce,
    broker: (raw.broker ?? "ibkr") as Broker,
    mode: (raw.mode ?? "PAPER") as TradingMode,
    parentOrderId: raw.parentOrderId != null ? Number(raw.parentOrderId) : undefined,
    bracketRole: (raw.bracketRole ?? undefined) as BracketRole | undefined,
    status: (raw.status ?? "UNKNOWN") as OrderStatus,
    createdAt: raw.createdAt ?? "",
    filledAt: raw.filledAt ?? undefined,
    updatedAt: raw.updatedAt ?? raw.createdAt ?? "",
    managedBy: (raw.managedBy ?? "user") as ManagedBy,
  };
}

export default function OrdersPage() {
  const [activeTab, setActiveTab] = useState<string>("All");
  const { data, isLoading, error } = useOrders();

  const orders: Order[] = useMemo(() => {
    const rawOrders = data?.orders ?? [];
    return rawOrders.map(mapDbOrder);
  }, [data]);

  const filteredOrders = useMemo(() => filterOrders(orders, activeTab), [orders, activeTab]);
  const groups = useMemo(() => groupOrdersByBracket(filteredOrders), [filteredOrders]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Orders</h1>
        <div className="flex gap-1 rounded-lg bg-muted/50 p-1 w-fit">
          {FILTER_TABS.map((tab) => (
            <div
              key={tab}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground"
            >
              {tab}
            </div>
          ))}
        </div>
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Symbol</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Side</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Type</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Qty</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Price</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Bracket</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">By</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Time</th>
                <th className="px-2 py-3" />
              </tr>
            </thead>
            <tbody>
              <TableRowSkeleton cols={10} />
              <TableRowSkeleton cols={10} />
              <TableRowSkeleton cols={10} />
              <TableRowSkeleton cols={10} />
              <TableRowSkeleton cols={10} />
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Orders</h1>
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <h2 className="mb-2 text-lg font-semibold text-loss">Failed to load orders</h2>
            <p className="text-sm text-muted-foreground">
              {error.message || "An unexpected error occurred."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Orders</h1>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 rounded-lg bg-muted/50 p-1 w-fit">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              activeTab === tab
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {filteredOrders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={activeTab === "All" ? "No orders yet" : `No ${activeTab.toLowerCase()} orders`}
          description={
            activeTab === "All"
              ? "Once you approve a trade proposal, bracket orders (entry + stop + target) will appear here with real-time status from your broker."
              : `There are no ${activeTab.toLowerCase()} orders to display.`
          }
          actionLabel={activeTab === "All" ? "View Proposals" : undefined}
          actionHref={activeTab === "All" ? "/proposals" : undefined}
          mood="info"
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-sm)]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Symbol
                </th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                  Side
                </th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                  Type
                </th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                  Qty
                </th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                  Price
                </th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                  Status
                </th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                  Bracket
                </th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                  By
                </th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                  Time
                </th>
                <th className="px-2 py-3" />
              </tr>
            </thead>
            <tbody>
              {groups.map((group) =>
                group.map((order, idx) => (
                  <OrderRow
                    key={order.id}
                    order={order}
                    isChild={idx > 0}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
