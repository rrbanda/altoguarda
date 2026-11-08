---
name: ui-chat
description: >
  Change the agent chat screen at /chat. Use for the thread, composer, stop
  button, tool rendering, and the mode footer. Requirement AR-F14. Chat can
  explain and propose. The composer must not approve or submit an order.
---

# Chat UI

Route `/chat`. Page `web/src/app/(dashboard)/chat/page.tsx`. Thread UI is `web/src/components/chat/ChatThread.tsx`. Requirement AR-F14.

## Procedure

1. The page is inside the dashboard shell, so the app header is already above it. The page adds a second bar with a portal target `#thread-sidebar-portal` and the Agent title. Agent status and the mode badge stay on the shell header only. Do not repeat `AgentStatusButton` in the chat bar. `ThreadListSidebar` renders into that portal from inside the assistant-ui provider. Do not mount a second thread list outside the provider.
2. The composer send button is `aria-label="Send message"`. Stop is `aria-label="Stop reply"` and calls `aui.thread.cancelRun()`. New chat is `aria-label="New chat"`. The conversation region is `aria-label="Conversation"`.
3. The footer reads `useTradingMode()`, not the server mode. It prints that flag plus "Agent proposes only — all trades require explicit approval". Keep that sentence. Do not change it to say chat can approve when the badge says PAPER.
4. Tool and markdown rendering stay in `components/chat/`. A tool card may show a proposed order. It must not be the approve control. Approval stays on `/proposals`.
5. Do not put broker credentials, the API key, or a mode switch in the thread. The system prompt on the server already includes `TRADING_MODE`. The footer flag can disagree with it. That disagreement is current. Do not hide it by forcing the footer onto the badge without saying so in the issue.

## Files

`chat/page.tsx`, `components/chat/ChatThread.tsx`, `ThreadListSidebar.tsx`, `markdown.tsx`, `agent-toolkit.tsx`. Shell badge behavior is `web-ui-shell`.
