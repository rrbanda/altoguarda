"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Bot } from "lucide-react";
import { ChatThread } from "@/components/chat/ChatThread";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const initialPrompt = searchParams.get("prompt") ?? undefined;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-border bg-card/50 px-4 py-2.5">
        <div id="thread-sidebar-portal" />
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-accent" />
          <span className="text-sm font-semibold text-foreground">Agent</span>
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <ChatThread initialPrompt={initialPrompt} />
      </div>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center">
          <span className="text-sm text-muted-foreground">Loading chat…</span>
        </div>
      }
    >
      <ChatPageInner />
    </Suspense>
  );
}
