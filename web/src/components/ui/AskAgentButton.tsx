"use client";

import Link from "next/link";
import { Bot } from "lucide-react";
import { cn } from "@/lib/utils";

interface AskAgentButtonProps {
  prompt: string;
  label?: string;
  className?: string;
}

export function AskAgentButton({ prompt, label, className }: AskAgentButtonProps) {
  const href = `/chat?prompt=${encodeURIComponent(prompt)}`;

  return (
    <Link
      href={href}
      title={label ?? "Ask Agent"}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-accent/40 hover:bg-muted/60 hover:text-foreground",
        className
      )}
    >
      <Bot className="h-3 w-3" />
      {label && <span>{label}</span>}
    </Link>
  );
}
