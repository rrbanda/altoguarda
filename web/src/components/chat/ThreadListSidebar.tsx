"use client";

/**
 * Thread List Sidebar — conversation history panel
 *
 * Uses assistant-ui ThreadListPrimitive for thread CRUD.
 * Adapted from portal/src/components/explore/thread-list.tsx
 * with web app's Tailwind design tokens.
 */

import { useState } from "react";
import {
  useAui,
  useAuiState,
  ThreadListPrimitive,
  ThreadListItemPrimitive,
} from "@assistant-ui/react";

export function ThreadListSidebar() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-sm backdrop-blur-sm transition-colors hover:text-foreground"
        aria-label={open ? "Close sidebar" : "Open history"}
      >
        {open ? <XIcon /> : <MenuIcon />}
      </button>

      {open && (
        <div
          className="fixed top-[var(--header-height)] right-0 bottom-0 left-[var(--shell-offset)] z-40 bg-black/20 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <div
        inert={open ? undefined : true}
        aria-hidden={!open}
        className={`fixed top-[var(--header-height)] bottom-0 left-[var(--shell-offset)] z-50 flex w-72 flex-col border-r border-border bg-background shadow-xl transition-transform duration-200 ${
          open ? "translate-x-0" : "pointer-events-none"
        }`}
        style={
          open
            ? undefined
            : {
                transform:
                  "translateX(calc(-100% - var(--shell-offset) - 1.5rem))",
              }
        }
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">
            History
          </h2>
          <div className="flex items-center gap-2">
            <NewChatButton onClose={() => setOpen(false)} />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-foreground/60 transition-colors hover:text-foreground"
              aria-label="Close sidebar"
            >
              <XIcon />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-2">
          <ThreadListPrimitive.Items>
            {({ threadListItem }) => (
              <ThreadListItemPrimitive.Root className="group flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted/60 data-[current]:bg-muted">
                <div
                  className={`min-w-0 flex-1 truncate ${
                    threadListItem.status === "archived"
                      ? "text-muted-foreground"
                      : "text-foreground"
                  }`}
                >
                  <ThreadListItemPrimitive.Title />
                </div>
                <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <ThreadListItemPrimitive.Archive className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground">
                    <ArchiveIcon />
                  </ThreadListItemPrimitive.Archive>
                  <ThreadListItemPrimitive.Delete className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:text-loss">
                    <TrashIcon />
                  </ThreadListItemPrimitive.Delete>
                </div>
              </ThreadListItemPrimitive.Root>
            )}
          </ThreadListPrimitive.Items>
          <EmptyListMessage />
        </div>
      </div>
    </>
  );
}

function NewChatButton({ onClose }: { onClose: () => void }) {
  const aui = useAui();

  return (
    <button
      type="button"
      onClick={() => {
        aui.threads.switchToNewThread();
        onClose();
      }}
      className="flex h-7 items-center gap-1 rounded-md border border-border px-2 text-xs font-medium text-muted-foreground transition-colors hover:border-accent/40 hover:text-foreground"
    >
      <PlusIcon />
      New
    </button>
  );
}

function EmptyListMessage() {
  const count = useAuiState((s) => s.threads.threadIds.length);
  if (count > 0) return null;

  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        No conversations yet
      </p>
      <p className="mt-1 text-xs text-muted-foreground/60">
        Start a new chat to get going
      </p>
    </div>
  );
}

/* ── Icons ── */

function MenuIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path strokeLinecap="round" d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path strokeLinecap="round" d="M12 5v14m7-7H5" />
    </svg>
  );
}

function ArchiveIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H2.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
      />
    </svg>
  );
}
