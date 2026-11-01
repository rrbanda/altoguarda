"use client";

import { ChatThread } from "@/components/chat/ChatThread";
import { ModeBadge } from "@/components/shell/ModeBadge";
import { Bot } from "lucide-react";

export default function ChatPage() {
  return (
    <div className="flex h-[calc(100vh-var(--header-height))] flex-col overflow-hidden">
      {/* Chat header */}
      <div className="flex items-center gap-3 border-b border-border bg-card/50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-accent" />
          <span className="text-sm font-medium text-foreground">
            Altoguarda Agent
          </span>
        </div>
        <ModeBadge className="ml-auto" />
      </div>

      {/* Thread fills remaining space */}
      <div className="flex-1 min-h-0">
        <ChatThread />
      </div>
    </div>
  );
}
