"use client";

import Link from "next/link";
import { Bot, Search, Zap, FileText } from "lucide-react";
import { Card } from "@/components/ui/Card";

interface AgentSummaryProps {
  pipelineWatchlist: number;
  pipelineOnDeck: number;
  pipelineActionable: number;
  pendingProposals: number;
}

export function AgentSummary({
  pipelineWatchlist,
  pipelineOnDeck,
  pipelineActionable,
  pendingProposals,
}: AgentSummaryProps) {
  const total = pipelineWatchlist + pipelineOnDeck + pipelineActionable;

  return (
    <div className="space-y-4 animate-fade-up">
      <Card variant="glass" className="p-4" noHover>
        <div className="flex items-center gap-2 mb-3">
          <Bot className="h-4 w-4 text-accent" />
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pipeline Status
          </span>
        </div>

        <div className="space-y-2 text-sm">
          {total > 0 ? (
            <>
              <PipelineRow
                label="Actionable"
                count={pipelineActionable}
                href="/discover?stage=ACTIONABLE"
                highlight
              />
              <PipelineRow
                label="On Deck"
                count={pipelineOnDeck}
                href="/discover?stage=ON_DECK"
              />
              <PipelineRow
                label="Watchlist"
                count={pipelineWatchlist}
                href="/discover?stage=WATCHLIST"
              />
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              No candidates in pipeline yet. Ask the agent to scan.
            </p>
          )}

          {pendingProposals > 0 && (
            <Link
              href="/proposals?tab=pending"
              className="mt-2 flex items-center gap-2 rounded-lg border border-accent/20 bg-accent/5 px-3 py-2 text-xs font-medium text-accent transition-colors hover:bg-accent/10"
            >
              <FileText className="h-3.5 w-3.5" />
              {pendingProposals} proposal{pendingProposals !== 1 ? "s" : ""} pending review
            </Link>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-2">
        <AgentAction
          label="Morning Routine"
          prompt="Run my morning routine: market regime, overnight developments, and what the pipeline found"
          icon={Zap}
        />
        <AgentAction
          label="Find Setups"
          prompt="Scan the market for swing trade setups. Show me what the pipeline found and any new opportunities."
          icon={Search}
        />
        <AgentAction
          label="Ask Anything"
          prompt=""
          icon={Bot}
        />
      </div>
    </div>
  );
}

function PipelineRow({
  label,
  count,
  href,
  highlight,
}: {
  label: string;
  count: number;
  href: string;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-lg px-2 py-1 transition-colors hover:bg-muted/60"
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={
          highlight && count > 0
            ? "text-sm font-semibold text-accent tabular-nums"
            : "text-sm font-medium tabular-nums"
        }
      >
        {count}
      </span>
    </Link>
  );
}

function AgentAction({
  label,
  prompt,
  icon: Icon,
}: {
  label: string;
  prompt: string;
  icon: React.ElementType;
}) {
  const href = prompt
    ? `/chat?prompt=${encodeURIComponent(prompt)}`
    : "/chat";

  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm font-medium text-foreground transition-all hover:border-accent/40 hover:bg-muted/60"
    >
      <Icon className="h-4 w-4 text-muted-foreground" />
      {label}
    </Link>
  );
}
