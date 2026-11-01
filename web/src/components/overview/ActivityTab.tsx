"use client";

import { TradeUpdatesPanel } from "./TradeUpdatesPanel";
import { ActivityFeed } from "./ActivityFeed";

export function ActivityTab() {
  return (
    <div className="h-full overflow-hidden grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
      {/* Left: Live trade updates (WebSocket) */}
      <div className="overflow-y-auto min-h-0">
        <TradeUpdatesPanel />
      </div>

      {/* Right: Account activity history */}
      <div className="overflow-y-auto min-h-0">
        <ActivityFeed />
      </div>
    </div>
  );
}
