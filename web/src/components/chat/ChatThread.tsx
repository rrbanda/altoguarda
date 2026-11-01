"use client";

/**
 * ChatThread — full agent chat UI with assistant-ui + AI SDK.
 *
 * Architecture (mirrored from portal/src/components/explore/thread.tsx):
 *   Browser (React) ←SSE→ Next.js /api/chat (relay) ←HTTP→ Hermes API
 *
 * Uses AssistantChatTransport + useChat + useAISDKRuntime for native
 * assistant-ui stream protocol consumption — tool calls, reasoning,
 * data parts all work automatically.
 */

import {
  Component,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import {
  ActionBarPrimitive,
  AssistantRuntimeProvider,
  AuiConfig,
  AuiIf,
  ComposerPrimitive,
  ErrorPrimitive,
  MessagePartPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  Tools,
  useAui,
  useAuiState,
} from "@assistant-ui/react";
import { useChat } from "@ai-sdk/react";
import { AssistantChatTransport, useAISDKRuntime } from "@assistant-ui/ai-sdk";
import { createPortal } from "react-dom";
import { ChatMarkdown } from "./markdown";
import { agentToolkit } from "./agent-toolkit";
import { ThreadListSidebar } from "./ThreadListSidebar";
import { useTradingMode } from "@/providers/TradingModeProvider";

/* ── Public entry point ─────────────────────────────────── */

export function ChatThread() {
  return (
    <ChatErrorBoundary>
      <Suspense fallback={<ChatLoadingFallback />}>
        <ChatThreadOuter />
      </Suspense>
    </ChatErrorBoundary>
  );
}

function ChatLoadingFallback() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="text-sm text-muted-foreground">Loading chat…</div>
    </div>
  );
}

/* ── Outer wrapper: manages session lifecycle ───────────── */

function ChatThreadOuter() {
  const [chatKey, setChatKey] = useState(0);
  const [showClearDialog, setShowClearDialog] = useState(false);
  const sessionIdRef = useRef<string | null>(null);

  return (
    <>
      <ChatThreadInner
        key={chatKey}
        onNewChat={() => setShowClearDialog(true)}
        onSessionId={(id) => {
          sessionIdRef.current = id;
        }}
      />
      {showClearDialog && (
        <ClearChatDialog
          onClear={() => {
            const sid = sessionIdRef.current;
            if (sid) {
              fetch(`/api/threads/${encodeURIComponent(sid)}`, {
                method: "DELETE",
              }).catch(() => {});
              sessionIdRef.current = null;
            }
            setChatKey((k) => k + 1);
            setShowClearDialog(false);
          }}
          onCancel={() => setShowClearDialog(false)}
        />
      )}
    </>
  );
}

/* ── Inner: runtime + transport wiring ──────────────────── */

function ChatThreadInner({
  onNewChat,
  onSessionId,
}: {
  onNewChat: () => void;
  onSessionId: (id: string) => void;
}) {
  const onSessionIdRef = useRef(onSessionId);
  onSessionIdRef.current = onSessionId;
  const capturedRef = useRef(false);

  const [transport] = useState(
    () =>
      new AssistantChatTransport({
        api: "/api/chat",
        fetch: async (input, init) => {
          const res = await globalThis.fetch(input, init);
          if (capturedRef.current || !res.body) return res;

          const [branch, passThrough] = res.body.tee();
          const reader = branch.getReader();
          const decoder = new TextDecoder();

          (async () => {
            try {
              let buf = "";
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buf += decoder.decode(value, { stream: true });
                const match = buf.match(
                  /"type"\s*:\s*"data-session-id"[^}]*"sessionId"\s*:\s*"([^"]+)"/
                );
                if (match) {
                  capturedRef.current = true;
                  onSessionIdRef.current(match[1]);
                  reader.cancel();
                  break;
                }
                if (buf.length > 4000) buf = buf.slice(-2000);
              }
            } catch {
              /* stream cancelled or ended */
            }
          })();

          return new Response(passThrough, {
            headers: res.headers,
            status: res.status,
          });
        },
      })
  );

  const chat = useChat({ transport });
  const runtime = useAISDKRuntime(chat);
  const config = AuiConfig({ tools: Tools({ toolkit: agentToolkit }) });

  return (
    <AssistantRuntimeProvider runtime={runtime} config={config}>
      <ThreadListSidebarPortal />
      <Thread onNewChat={onNewChat} />
    </AssistantRuntimeProvider>
  );
}

/* ── Thread List Sidebar Portal ─────────────────────────── */

function ThreadListSidebarPortal() {
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.getElementById("thread-sidebar-portal");
    setTarget(el);
  }, []);

  if (!target) return null;
  return createPortal(<ThreadListSidebar />, target);
}

/* ── Clear Chat Dialog ──────────────────────────────────── */

function ClearChatDialog({
  onClear,
  onCancel,
}: {
  onClear: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel}
          className="absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Close"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        <h2 className="text-lg font-semibold text-foreground">
          Clear current chat?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Your current conversation will be discarded. Start a fresh
          session with the agent.
        </p>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={onClear}
            className="flex h-11 w-full items-center justify-center rounded-full border border-border/70 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Clear chat
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-11 w-full items-center justify-center rounded-full text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Error Boundary ─────────────────────────────────────── */

class ChatErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(
      "[chat] error boundary caught:",
      error,
      info.componentStack
    );
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-lg font-semibold text-foreground">
            Something went wrong
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            The chat encountered an error.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-4 rounded-full border border-border/70 px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:border-border hover:text-foreground"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ── Thread Layout ──────────────────────────────────────── */

function Thread({ onNewChat }: { onNewChat: () => void }) {
  return (
    <ThreadPrimitive.Root className="relative flex h-full min-h-0 flex-col">
      <ReplyAnnouncer />

      <ThreadPrimitive.Viewport
        aria-label="Conversation"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6"
      >
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col py-8">
          <AuiIf
            condition={(state) => state.thread.messages.length === 0}
          >
            <EmptyState />
          </AuiIf>
          <ThreadPrimitive.Messages>
            {({ message }) =>
              message.role === "user" ? (
                <UserMessage />
              ) : (
                <AssistantMessage />
              )
            }
          </ThreadPrimitive.Messages>
        </div>
      </ThreadPrimitive.Viewport>

      <div className="relative shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-background to-transparent" />
        <div className="relative mx-auto w-full max-w-3xl">
          <ThreadPrimitive.ScrollToBottom
            aria-label="Scroll to latest"
            className="absolute bottom-full right-0 mb-3 inline-flex h-8 items-center rounded-full border border-border/70 bg-card px-3 text-xs font-medium text-muted-foreground shadow-sm transition-opacity hover:text-foreground disabled:pointer-events-none disabled:opacity-0"
          >
            Latest ↓
          </ThreadPrimitive.ScrollToBottom>
          <Composer onNewChat={onNewChat} />
          <ComposerFooter />
        </div>
      </div>
    </ThreadPrimitive.Root>
  );
}

/* ── Empty State ────────────────────────────────────────── */

const SUGGESTIONS = [
  { prompt: "Give me the morning briefing", label: "☀️ Morning briefing" },
  {
    prompt: "Scan the market for VCP and pullback setups",
    label: "🔍 Scan for setups",
  },
  {
    prompt: "What does my portfolio look like today?",
    label: "📊 Portfolio status",
  },
  {
    prompt: "Show me the portfolio risk summary and circuit breaker status",
    label: "🛡️ Risk summary",
  },
  {
    prompt: "What's the current market regime and breadth?",
    label: "🌡️ Market regime",
  },
  {
    prompt: "Review yesterday's performance and any overnight developments",
    label: "📅 Review yesterday",
  },
];

function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-2 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-accent/30 bg-accent/15">
        <span className="text-2xl">📡</span>
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-foreground">
        Altoguarda Agent
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        Your swing trading assistant. Ask about your portfolio, scan for
        setups, analyze risk, or get your daily briefing.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {SUGGESTIONS.map((s) => (
          <ThreadPrimitive.Suggestion
            key={s.prompt}
            prompt={s.prompt}
            send
            className="rounded-full border border-border bg-muted/50 px-4 py-2 text-sm text-foreground/70 transition-colors hover:border-accent/40 hover:bg-muted/80 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {s.label}
          </ThreadPrimitive.Suggestion>
        ))}
      </div>
    </div>
  );
}

/* ── Composer ────────────────────────────────────────────── */

function Composer({ onNewChat }: { onNewChat?: () => void }) {
  const hasMessages = useAuiState(
    (state) => state.thread.messages.length > 0
  );

  return (
    <ComposerPrimitive.Root className="flex items-end gap-2 rounded-[1.75rem] border border-border bg-muted/40 py-2 pl-2 pr-2 backdrop-blur-md transition-colors focus-within:border-accent/50">
      {onNewChat && hasMessages && (
        <button
          type="button"
          aria-label="New chat"
          onClick={onNewChat}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
        >
          <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.8}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 4.5v15m7.5-7.5h-15"
            />
          </svg>
        </button>
      )}
      <ComposerPrimitive.Input
        autoFocus
        rows={1}
        placeholder="Ask about your portfolio, market, or trades..."
        className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 pl-2 text-[15px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground"
      />
      <AuiIf condition={(state) => state.thread.isRunning}>
        <StopButton />
      </AuiIf>
      <AuiIf condition={(state) => !state.thread.isRunning}>
        <ComposerPrimitive.Send
          aria-label="Send message"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white transition-colors hover:bg-accent/90 disabled:bg-muted-foreground/35"
        >
          <ArrowUp />
        </ComposerPrimitive.Send>
      </AuiIf>
    </ComposerPrimitive.Root>
  );
}

function ComposerFooter() {
  const { mode } = useTradingMode();
  return (
    <p className="px-2 pt-2 text-center text-[11px] leading-relaxed text-muted-foreground">
      <span
        className={
          mode === "LIVE"
            ? "font-semibold text-live-mode"
            : "text-paper-mode"
        }
      >
        {mode}
      </span>{" "}
      mode · Agent proposes only — all trades require explicit approval
    </p>
  );
}

function StopButton() {
  const aui = useAui();

  return (
    <button
      type="button"
      aria-label="Stop reply"
      onClick={() => aui.thread.cancelRun()}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-loss text-white transition-colors hover:bg-loss/80"
    >
      <span className="h-2.5 w-2.5 rounded-[2px] bg-current" />
    </button>
  );
}

/* ── Messages ───────────────────────────────────────────── */

function UserMessage() {
  return (
    <MessagePrimitive.Root className="mb-6 flex justify-end">
      <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg border border-accent/25 bg-accent/10 px-4 py-2.5 text-[15px] leading-relaxed text-foreground">
        <MessagePrimitive.Parts>
          {({ part }) =>
            part.type === "text" ? <UserText /> : null
          }
        </MessagePrimitive.Parts>
      </div>
    </MessagePrimitive.Root>
  );
}

function UserText() {
  return <MessagePartPrimitive.Text />;
}

function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="group mb-8">
      <MessageLoadingIndicator />
      <MessagePrimitive.Parts>
        {({ part }) => {
          if (part.type === "reasoning") return <ReasoningDisplay />;
          if (part.type === "text") return <AssistantText />;
          if (part.type === "tool-call") return <ToolCallUI />;
          if (part.type === "data") return <DataPartDisplay />;
          return null;
        }}
      </MessagePrimitive.Parts>
      <StallDetector />
      <MessagePrimitive.Error>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <ErrorPrimitive.Root
            className="text-sm text-muted-foreground"
            role="alert"
          >
            <ErrorPrimitive.Message />
          </ErrorPrimitive.Root>
          <ActionBarPrimitive.Reload className="rounded-full border border-border/70 px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:border-border hover:text-foreground">
            Try again
          </ActionBarPrimitive.Reload>
        </div>
      </MessagePrimitive.Error>
      <AssistantActionBar />
    </MessagePrimitive.Root>
  );
}

function AssistantText() {
  const part = useAuiState(
    (state) => (state.part.type === "text" ? state.part : null)
  );
  if (!part) return null;
  const running = part.status?.type === "running";
  if (!part.text) return null;

  return (
    <div>
      <ChatMarkdown text={part.text} />
      {running ? (
        <span className="ml-0.5 inline-block h-4 w-px animate-pulse bg-accent align-middle" />
      ) : null}
    </div>
  );
}

/* ── Reasoning / Thinking ───────────────────────────────── */

function ReasoningDisplay() {
  const part = useAuiState(
    (state) => (state.part.type === "reasoning" ? state.part : null)
  );
  const [collapsed, setCollapsed] = useState(false);
  const wasRunning = useRef(true);

  const running = part?.status?.type === "running";

  useEffect(() => {
    if (wasRunning.current && !running) setCollapsed(true);
    wasRunning.current = !!running;
  }, [running]);

  if (!part) return null;
  const text = (part as { text?: string }).text ?? "";
  if (!text && !running) return null;

  const visible = !collapsed || running;

  return (
    <div className="my-2">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        {running ? (
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
        ) : (
          <span>💭</span>
        )}
        <span>
          {running ? "Thinking\u2026" : "Thought process"}
        </span>
        {!running && (
          <svg
            className={`h-3 w-3 transition-transform ${collapsed ? "" : "rotate-180"}`}
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m19.5 8.25-7.5 7.5-7.5-7.5"
            />
          </svg>
        )}
      </button>
      {visible && text && (
        <div className="mt-1.5 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-muted/40 px-3 py-2 font-mono text-xs leading-relaxed text-muted-foreground">
          {text}
        </div>
      )}
    </div>
  );
}

/* ── Data Part Display ──────────────────────────────────── */

function DataPartDisplay() {
  const part = useAuiState(
    (state) => (state.part.type === "data" ? state.part : null)
  );
  const messageRunning = useAuiState(
    (state) => state.message.status?.type === "running"
  );

  if (!part) return null;

  const name = (part as { name?: string }).name;
  const data = (part as { data?: Record<string, unknown> }).data;

  if (name === "agent-status") {
    const statusText =
      typeof data?.text === "string" ? data.text : "";
    if (!statusText || !messageRunning) return null;
    return (
      <div className="my-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
        <span>{statusText}</span>
      </div>
    );
  }

  if (name === "agent-log") {
    const logText =
      typeof data?.text === "string" ? data.text : "";
    if (!logText) return null;
    return (
      <div className="my-1.5 rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
        {logText}
      </div>
    );
  }

  return null;
}

/* ── Tool Call UI ───────────────────────────────────────── */

function ToolCallUI() {
  const part = useAuiState(
    (state) => (state.part.type === "tool-call" ? state.part : null)
  );
  if (!part) return null;

  const isRunning = part.status?.type === "running";
  const args = part.args as Record<string, unknown> | undefined;
  const result = part.result as Record<string, unknown> | undefined;
  const dynamicLabel =
    typeof args?.command === "string" ? args.command : null;
  const argEmoji =
    typeof args?.emoji === "string" ? args.emoji : null;
  const resultSummary =
    typeof result?.summary === "string" ? result.summary : null;
  const resultEmoji =
    typeof result?.emoji === "string" ? result.emoji : null;
  const resultLabel =
    typeof result?.label === "string" ? result.label : null;
  const duration =
    typeof result?.duration_s === "number" ? result.duration_s : null;

  const TOOL_EMOJIS: Record<string, string> = {
    get_portfolio: "📊",
    scan_market: "🔍",
    evaluate_setup: "📈",
    get_account: "🏦",
    assess_regime: "🌡️",
    get_orders: "📋",
    create_order: "📝",
    morning_briefing: "☀️",
    risk_summary: "🛡️",
    terminal: "💻",
    web_search: "🔍",
    delegate_task: "🤖",
    memory: "🧠",
  };

  const emoji =
    argEmoji ?? resultEmoji ?? TOOL_EMOJIS[part.toolName] ?? "⚙️";
  const displayLabel =
    dynamicLabel ?? resultLabel ?? null;

  if (isRunning) {
    return (
      <div className="my-2 flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
          <span>{emoji}</span>
          <span>
            {displayLabel ??
              `${part.toolName.replace(/_/g, " ")}\u2026`}
          </span>
        </span>
      </div>
    );
  }

  return (
    <div className="my-2 flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span className="text-profit">✓</span>
        <span>{emoji}</span>
        <span>
          {displayLabel ?? part.toolName.replace(/_/g, " ")}
          {resultSummary && !displayLabel
            ? ` — ${resultSummary}`
            : ""}
        </span>
      </span>
      {duration !== null && (
        <span className="ml-auto tabular-nums text-muted-foreground/80">
          {duration < 1
            ? `${Math.round(duration * 1000)}ms`
            : `${duration.toFixed(1)}s`}
        </span>
      )}
    </div>
  );
}

/* ── Action Bar ─────────────────────────────────────────── */

function AssistantActionBar() {
  const isRunning = useAuiState(
    (state) => state.message.status?.type === "running"
  );
  if (isRunning) return null;

  return (
    <ActionBarPrimitive.Root
      hideWhenRunning
      autohide="not-last"
      className="mt-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 data-[state=visible]:opacity-100"
    >
      <CopyButton />
    </ActionBarPrimitive.Root>
  );
}

function CopyButton() {
  const [copied, setCopied] = useState(false);

  return (
    <ActionBarPrimitive.Copy
      copiedDuration={1500}
      onClick={() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex h-7 items-center gap-1 rounded-full border border-border px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-accent/40 hover:text-foreground"
    >
      {copied ? (
        <>
          <svg
            className="h-3 w-3"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m4.5 12.75 6 6 9-13.5"
            />
          </svg>
          Copied
        </>
      ) : (
        <>
          <svg
            className="h-3 w-3"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15.666 3.888A2.25 2.25 0 0 0 13.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 0 1-.75.75H9.75a.75.75 0 0 1-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 0 1-2.25 2.25H6.75A2.25 2.25 0 0 1 4.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 0 1 1.927-.184"
            />
          </svg>
          Copy
        </>
      )}
    </ActionBarPrimitive.Copy>
  );
}

/* ── Stall / loading indicators ─────────────────────────── */

const STALL_TIMEOUT_MS = 30_000;

function StallDetector() {
  const isRunning = useAuiState(
    (state) => state.message.status?.type === "running"
  );
  const hasContent = useAuiState(
    (state) =>
      state.message.content?.some(
        (part: { type: string; text?: string }) =>
          (part.type === "text" && (part.text?.length ?? 0) > 0) ||
          part.type === "tool-call" ||
          part.type === "reasoning"
      ) ?? false
  );
  const [stalled, setStalled] = useState(false);
  const aui = useAui();

  useEffect(() => {
    if (!isRunning || hasContent) {
      setStalled(false);
      return;
    }
    const timer = window.setTimeout(
      () => setStalled(true),
      STALL_TIMEOUT_MS
    );
    return () => window.clearTimeout(timer);
  }, [isRunning, hasContent]);

  if (!stalled) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
      <span>The response is taking longer than expected.</span>
      <button
        type="button"
        onClick={() => aui.thread.cancelRun()}
        className="rounded-full border border-border/70 px-3 py-1 text-xs font-medium transition-colors hover:border-border hover:text-foreground"
      >
        Stop and try again
      </button>
    </div>
  );
}

function MessageLoadingIndicator() {
  const isRunning = useAuiState(
    (state) => state.message.status?.type === "running"
  );
  const hasContent = useAuiState(
    (state) =>
      state.message.content?.some(
        (part: { type: string; text?: string }) =>
          (part.type === "text" && (part.text?.length ?? 0) > 0) ||
          part.type === "tool-call" ||
          part.type === "reasoning"
      ) ?? false
  );

  if (!isRunning || hasContent) return null;
  return <Typing />;
}

function Typing() {
  return (
    <span
      className="inline-flex items-center gap-1 py-2"
      aria-hidden="true"
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground" />
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground [animation-delay:150ms]" />
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground [animation-delay:300ms]" />
    </span>
  );
}

function ReplyAnnouncer() {
  const running = useAuiState((state) => state.thread.isRunning);
  const wasRunning = useRef(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (wasRunning.current && !running) setMessage("Reply ready");
    wasRunning.current = running;
  }, [running]);

  return (
    <p className="sr-only" aria-live="polite">
      {message}
    </p>
  );
}

function ArrowUp() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 19V5M6 11l6-6 6 6"
      />
    </svg>
  );
}
