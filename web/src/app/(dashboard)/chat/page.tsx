"use client";

import { ChatThread } from "@/components/chat/ChatThread";
import { AgentStatusButton } from "@/components/shell/AgentStatusButton";
import { ModeBadge } from "@/components/shell/ModeBadge";

export default function ChatPage() {
  return (
    <div className="flex h-[calc(100vh-var(--header-height))] flex-col overflow-hidden">
      {/* Chat header */}
      <div className="flex items-center gap-3 border-b border-border bg-card/50 px-4 py-2.5">
        {/* ThreadListSidebar is rendered inside ChatThread (needs AuiProvider context) */}
        <div id="thread-sidebar-portal" />
        <div className="ml-auto flex items-center gap-3">
          <AgentStatusButton />
          <ModeBadge />
        </div>
      </div>

      {/* Thread fills remaining space */}
      <div className="min-h-0 flex-1">
        <ChatThread />
      </div>
    </div>
  );
}
