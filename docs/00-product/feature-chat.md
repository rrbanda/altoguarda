# Feature Spec: Agent Chat

**Status:** DRAFT
**Date:** 2026-11-02
**PRD ID:** AR-F14 (Agent Chat)

---

## 1. Purpose

The chat interface lets the user **converse with the Hermes AI agent** — ask questions about market conditions, request ad-hoc analysis, draft trade plans, or understand the system's reasoning. The agent has full access to momentum-mcp tools and dashboard APIs, but **cannot bypass trading policies or submit orders through chat**.

---

## 2. Capabilities

| What the agent CAN do via chat | What it CANNOT do |
|---------------------------------|-------------------|
| Run analysis on any ticker | Submit broker orders |
| Explain its reasoning for a proposal | Approve proposals |
| Fetch live quotes and technical data | Change trading mode |
| Draft trade plans | Override risk limits |
| Assess market regime | Access broker credentials |
| Recall past trade lessons | Disable circuit breakers |
| Create alerts and watchlist entries | Bypass approval gate |

---

## 3. Architecture

```
Browser (ChatThread)
    │
    ▼
POST /api/chat (streaming)
    │
    ▼
Hermes Agent (OpenAI-compatible)
    │  ← stream: true
    │  ← Tool calls: momentum-mcp, dashboard APIs
    │
    ▼
SSE chunks → browser renders in real-time
```

### Thread Persistence

Conversations are stored in PostgreSQL as threads with messages. Users can continue past conversations or start new ones.

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/threads` | GET | List conversation threads |
| `/api/threads` | POST | Create new thread |
| `/api/threads/[id]` | GET | Get thread with messages |
| `/api/threads/[id]/messages` | POST | Send message (streams response) |
| `/api/chat` | POST | Quick chat (no thread persistence) |

---

## 4. UI Components

**Chat Page** (`/chat`): Full-height conversation interface with:
- Message bubbles (user + assistant)
- Streaming text rendering with typing indicator
- Tool call visualization (shows which MCP tools the agent is using)
- Markdown rendering (code blocks, tables, lists)
- Thread sidebar for conversation history
- Pre-filled prompts from other pages (e.g., "Draft Plan for AAPL")

---

## 5. Agent Status

| Route | Purpose |
|-------|---------|
| `/api/agent-status` | Check if Hermes is reachable (health ping) |

Shown as a connectivity indicator in the sidebar. Polls every 30 seconds.

---

## 6. Implementation Status

| Component | Status |
|-----------|--------|
| Chat route (streaming) | ✅ Built |
| Thread persistence (CRUD) | ✅ Built |
| Tool call rendering | ✅ Built |
| Markdown rendering | ✅ Built |
| Agent status indicator | ✅ Built |
| Chat page | ✅ Built |
| Pre-filled prompts from other pages | ✅ Built |
