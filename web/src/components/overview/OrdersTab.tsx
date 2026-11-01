"use client";

import { PendingPanel } from "./PendingPanel";
import { useOrders } from "@/lib/hooks/use-orders";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn, formatCurrency } from "@/lib/utils";
import { ClipboardList, CheckCircle2, Clock } from "lucide-react";

interface OrderRow {
  id: string;
  symbol: string;
  side: string;
  orderType?: string;
  limitPrice?: string | number;
  stopPrice?: string | number;
  quantity?: string | number;
  filledAvgPrice?: string | number;
  filledQuantity?: string | number;
}

interface OrdersTabProps {
  pendingCount: number;
  unprotectedPositions: number;
}

export function OrdersTab({
  pendingCount,
  unprotectedPositions,
}: OrdersTabProps) {
  const { data: openOrders, isLoading: openLoading } = useOrders({
    status: "open",
  });
  const { data: filledOrders, isLoading: filledLoading } = useOrders({
    status: "filled",
  });

  const opens = (openOrders?.orders ?? []) as unknown as OrderRow[];
  const fills = (filledOrders?.orders ?? []) as unknown as OrderRow[];

  return (
    <div className="h-full overflow-hidden grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
      {/* Left column */}
      <div className="flex flex-col gap-4 overflow-y-auto min-h-0">
        {/* Pending approvals */}
        <PendingPanel
          pendingApprovals={pendingCount}
          unprotectedPositions={unprotectedPositions}
        />

        {/* Open orders at broker */}
        <Card className="flex-1 overflow-hidden p-0">
          <CardHeader className="px-6 pt-5 pb-0">
            <CardTitle>
              Open Orders
              {opens.length > 0 && (
                <span className="ml-1.5 rounded-md bg-accent/10 px-1.5 py-0.5 text-accent text-[10px] font-bold tabular-nums">
                  {opens.length}
                </span>
              )}
            </CardTitle>
          </CardHeader>

          <div className="overflow-y-auto max-h-[40vh] p-2">
            {openLoading ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 rounded-lg bg-muted/30 animate-pulse" />
                ))}
              </div>
            ) : opens.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No open orders"
                description="All stop-loss and take-profit orders will appear here"
                mood="info"
              />
            ) : (
              <div className="divide-y divide-border">
                {opens.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/30 transition-colors"
                  >
                    <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-semibold">{order.symbol}</span>
                        <span
                          className={cn(
                            "text-[10px] font-medium uppercase",
                            order.side === "buy" ? "text-profit" : "text-loss"
                          )}
                        >
                          {order.side}
                        </span>
                        <span className="text-muted-foreground">
                          {order.orderType?.replace("_", " ")}
                        </span>
                      </div>
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      {order.limitPrice && (
                        <span className="font-medium">
                          {formatCurrency(Number(order.limitPrice))}
                        </span>
                      )}
                      {order.stopPrice && (
                        <span className="font-medium text-loss ml-1">
                          stop {formatCurrency(Number(order.stopPrice))}
                        </span>
                      )}
                      <div className="text-[10px] text-muted-foreground">
                        {order.quantity} qty
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Right column: Recent fills */}
      <div className="overflow-y-auto min-h-0">
        <Card className="overflow-hidden p-0 h-full">
          <CardHeader className="px-6 pt-5 pb-0">
            <CardTitle>
              Recent Fills
              {fills.length > 0 && (
                <span className="ml-1.5 rounded-md bg-profit/10 px-1.5 py-0.5 text-profit text-[10px] font-bold tabular-nums">
                  {fills.length}
                </span>
              )}
            </CardTitle>
          </CardHeader>

          <div className="overflow-y-auto p-2">
            {filledLoading ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 rounded-lg bg-muted/30 animate-pulse" />
                ))}
              </div>
            ) : fills.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No recent fills"
                description="Filled orders from today's session will appear here"
                mood="info"
              />
            ) : (
              <div className="divide-y divide-border">
                {fills.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/30 transition-colors"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-profit shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-semibold">{order.symbol}</span>
                        <span
                          className={cn(
                            "text-[10px] font-medium uppercase",
                            order.side === "buy" ? "text-profit" : "text-loss"
                          )}
                        >
                          {order.side}
                        </span>
                      </div>
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      {order.filledAvgPrice && (
                        <span className="font-medium">
                          {formatCurrency(Number(order.filledAvgPrice))}
                        </span>
                      )}
                      <div className="text-[10px] text-muted-foreground">
                        {order.filledQuantity ?? order.quantity} filled
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
