"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ChatThread } from "@/components/chat/ChatThread";
import { AgentStatusButton } from "@/components/shell/AgentStatusButton";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const initialPrompt = searchParams.get("prompt") ?? undefined;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Chat header */}
      <div className="flex items-center gap-3 border-b border-border bg-card/50 px-4 py-2.5">
        {/* ThreadListSidebar is rendered inside ChatThread (needs AuiProvider context) */}
        <div id="thread-sidebar-portal" />
        <div className="ml-auto flex items-center gap-3">
          <AgentStatusButton />
        </div>
      </div>

      {/* Thread fills remaining space */}
      <div className="min-h-0 flex-1">
        <ChatThread initialPrompt={initialPrompt} />
      </div>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense>
      <ChatPageInner />
    </Suspense>
  );
}
