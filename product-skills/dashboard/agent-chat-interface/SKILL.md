---
name: agent-chat-interface
description: >
  Real-time agent conversation UI using @assistant-ui/react primitives
  and Hermes WebSocket integration. Renders streaming agent responses,
  tool call progress with rich result cards, reasoning/thinking display,
  multi-turn context, session management, and inline trading actions.
  Follows the portal project architecture: server-side WebSocket relay,
  browser-side SSE consumption, and AssistantRuntimeProvider-based
  rendering. This is the primary interface for interacting with the
  Altoguarda agent.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Agent, Chat, Conversation, Hermes, MCP, WebSocket, Streaming, Trading, Swing-Trading]
    related_skills: [agent-conversation, dashboard-overview, dashboard-approval, morning-briefing, end-of-day-review]
---

# Agent Chat Interface

**AGENTS.md rule #2: The agent proposes and explains. It never holds
live broker credentials or submits orders autonomously. Every broker
action flows through the deterministic approval gateway, not through
chat messages.**

## Architecture Overview

```
┌─────────────┐    SSE/fetch     ┌──────────────┐    WebSocket
│  Browser     │ ←──────────────→ │  Next.js API  │ ←──────────→ Hermes
│  (React)     │   POST /api/chat │  route.ts     │   Agent runtime
│              │                  │  (relay)      │
│ @assistant-ui│                  │               │
│  /react      │                  │  Translates   │
│  primitives  │                  │  Hermes events│
│              │                  │  to UI events │
└─────────────┘                  └──────────────┘
```

### Server-Side Relay (route.ts)

The Next.js API route handles two flows:

1. **Session creation**: POST with `createSession: true`
   - Authenticates with Hermes dashboard API (cookie-based)
   - Creates a new agent session
   - Returns session ID and ticket

2. **Message relay**: POST with message content
   - Opens WebSocket to Hermes using session ticket
   - Sends user message via WebSocket
   - Translates Hermes events to readable SSE stream for browser
   - Handles reconnection and error recovery

### Hermes Event Protocol

Events received from Hermes WebSocket and translated:

| Hermes Event | UI Translation | Rendering |
|--------------|----------------|-----------|
| `message.start` | New assistant message | Create message bubble |
| `message.delta` | Text chunk | Append to streaming text |
| `message.complete` | Message finished | Finalize, remove cursor |
| `tool.start` | Tool call initiated | Show tool card with spinner |
| `tool.complete` | Tool returned result | Show rich result card |
| `subagent.start` | Sub-agent spawned | Show sub-agent indicator |
| `subagent.complete` | Sub-agent done | Show sub-agent result |
| `status.update` | Agent status change | Update status indicator |
| `session.title` | Session renamed | Update sidebar title |
| `reasoning.delta` | Thinking/reasoning | Show in collapsible block |
| `error` | Error occurred | Show error banner |

### Session Management

- Each conversation is a Hermes session with a unique ID
- Sessions persist across page refreshes
- Session list in sidebar for conversation history
- New session creation: "New Chat" button
- Session titles auto-generated from first message

## Chat Thread Layout

```
┌─────────────────────────────────────────────────────────────┐
│  [PAPER]  Altoguarda Agent                    [New Chat]    │
├──────────┬──────────────────────────────────────────────────┤
│          │                                                  │
│ SESSIONS │  THREAD                                          │
│ ┌──────┐ │                                                  │
│ │Today │ │  ┌── USER ────────────────────────────────────┐ │
│ │  Morn-│ │  │ What does my portfolio look like today?    │ │
│ │  ing  │ │  └───────────────────────────────────────────┘ │
│ │  brief│ │                                                  │
│ │      │ │  ┌── AGENT ───────────────────────────────────┐ │
│ │Yester│ │  │ Let me check your current positions...      │ │
│ │  Why  │ │  │                                             │ │
│ │  did  │ │  │ ┌─ 🔧 get_portfolio ──────────────────┐   │ │
│ │  AAPL │ │  │ │ ✅ Retrieved 3 positions             │   │ │
│ │  ...  │ │  │ │ AAPL: +1.2R  NVDA: +0.3R  MSFT: -0.2R│  │ │
│ │      │ │  │ └──────────────────────────────────────┘   │ │
│ │Last  │ │  │                                             │ │
│ │  Week │ │  │ You have 3 open positions with a total     │ │
│ │  ...  │ │  │ heat of 1.8%. Portfolio is healthy...       │ │
│ │      │ │  └───────────────────────────────────────────┘ │
│ └──────┘ │                                                  │
│          │  ┌── COMPOSER ────────────────────────────────┐ │
│          │  │ Ask about your portfolio, market, or trades │ │
│          │  │                                    [Send ↑] │ │
│          │  └───────────────────────────────────────────┘ │
│          │                                                  │
└──────────┴──────────────────────────────────────────────────┘
```

## Component Architecture

### Using @assistant-ui/react Primitives

```
<AssistantRuntimeProvider runtime={hermesRuntime}>
  <ThreadPrimitive.Root>
    <ThreadPrimitive.Viewport>
      <ThreadPrimitive.Messages
        components={{
          UserMessage,
          AssistantMessage,
        }}
      />
      <ThreadPrimitive.ScrollToBottom />
    </ThreadPrimitive.Viewport>

    <ComposerPrimitive.Root>
      <ComposerPrimitive.Input />
      <ComposerPrimitive.Send />
      <ComposerPrimitive.Cancel />
    </ComposerPrimitive.Root>
  </ThreadPrimitive.Root>
</AssistantRuntimeProvider>
```

### Custom Runtime Adapter

Create a Hermes-compatible runtime that:
- Implements `ExternalStoreRuntime` from @assistant-ui/react
- Manages WebSocket connection lifecycle
- Converts Hermes events to assistant-ui message format
- Handles streaming text accumulation
- Manages tool call state transitions

### Message Components

#### UserMessage
- User avatar (configurable)
- Message text with markdown rendering
- Timestamp
- Edit capability (re-send with modification)

#### AssistantMessage
- Agent avatar (Altoguarda branded)
- Streaming text with cursor animation
- Embedded tool call cards (inline with text)
- Reasoning/thinking blocks (collapsible)
- Message actions: copy, regenerate

## Tool Call Rendering

### Tool Call Card States

#### Running State
```
┌─ 🔧 scan_market ──────────────────────────────────┐
│ ⏳ Scanning universe for VCP and pullback setups... │
│ ░░░░░░░░░░░░░░░░░░░░ (indeterminate spinner)      │
└────────────────────────────────────────────────────┘
```

#### Complete State (success)
```
┌─ 🔧 scan_market ──────────────────────────── ✅ ──┐
│ Found 12 candidates                                │
│ ┌──────────────────────────────────────────────┐   │
│ │ Top 5:                                       │   │
│ │ AEHR (87) · ONON (82) · CELH (78)          │   │
│ │ SMCI (75) · PLTR (72)                       │   │
│ │                                              │   │
│ │ [View All in Discovery →]                    │   │
│ └──────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────┘
```

#### Complete State (error)
```
┌─ 🔧 get_account ──────────────────────────── ❌ ──┐
│ Error: Authentication failed                       │
│ The broker API returned 401. Check credentials.    │
│ [View Health Dashboard →]                          │
└────────────────────────────────────────────────────┘
```

### Tool-Specific Rich Cards

Define custom renderers for each MCP tool:

| Tool | Rich Card Content |
|------|------------------|
| `get_portfolio` | Position table with P&L, R-multiples |
| `scan_market` | Candidate list with scores, link to Discovery |
| `evaluate_setup` | SEPA checklist, score, mini chart |
| `get_account` | Account summary, buying power, mode |
| `analyze_breadth` | Breadth indicators, regime badge |
| `get_stock_bars` | Inline candlestick chart |
| `create_order` | Order confirmation card (PAPER only!) |
| `get_orders` | Order list with states |

### Tool Toolkit Definition

Using `defineToolkit` from @assistant-ui/react:

```typescript
const alphaRadarToolkit = defineToolkit({
  tools: {
    get_portfolio: {
      render: PortfolioToolCard,
      unstable_toolCallProgress: true,
    },
    scan_market: {
      render: ScanResultsCard,
      unstable_toolCallProgress: true,
    },
    evaluate_setup: {
      render: SetupEvaluationCard,
      unstable_toolCallProgress: true,
    },
    // ... all MCP tools
  },
  fallback: GenericToolCard,
});
```

## Reasoning / Thinking Display

When the agent shows its reasoning:

```
┌─ 💭 Thinking ──────────────────────────────────────┐
│ ▼ (click to expand)                                │
│                                                     │
│ The user wants to know about portfolio health.      │
│ I should check:                                     │
│ 1. Current positions and P&L                        │
│ 2. Stop-loss verification status                    │
│ 3. Portfolio heat vs limits                          │
│ 4. Any upcoming earnings or events                   │
│                                                     │
│ I'll start with get_portfolio to see positions...    │
└─────────────────────────────────────────────────────┘
```

- Collapsible by default (user preference)
- Streamed in real-time via `reasoning.delta` events
- Monospace font, slightly dimmed text
- Toggle in settings: show/hide reasoning

## Inline Trading Actions

The chat can trigger actions that navigate to other dashboard pages:

- "Approve this trade" → opens dashboard-approval with the proposal
- "Show me the chart" → opens dashboard-discovery with candidate
- "Trail the stop" → opens position detail with trail action
- "Run a scan" → triggers scan and shows results inline

These are rendered as clickable action buttons in the message:

```
[Approve Trade →]  [View in Discovery →]  [Open Position Detail →]
```

## Error Handling

### Connection Errors
- WebSocket disconnect: show banner "Reconnecting..." with retry counter
- API route error: show error message with "Retry" button
- Session expired: prompt to create new session

### Stall Detection
- If no events received for 30 seconds during streaming: show
  "Agent may be taking longer than expected" with cancel option
- If no events for 60 seconds: show "Connection may be lost" with
  reconnect option

### Error Recovery
- Failed tool calls show error with retry option
- Partial messages are preserved on disconnect
- Session state survives page refresh

## Composer

### Input Features
- Multi-line text input (auto-resize)
- Send on Enter, Shift+Enter for new line
- Cancel button during streaming (stops generation)
- Clear button
- Character count (optional)

### Suggested Prompts
On empty thread, show suggestion chips:

```
┌─────────────────────────────────────────────────────────────┐
│  Suggested:                                                  │
│  [Morning briefing]  [Scan for setups]  [Portfolio status]  │
│  [Review yesterday]  [Trail AAPL stop]  [Risk summary]      │
└─────────────────────────────────────────────────────────────┘
```

### Context-Aware Suggestions
After agent response, show relevant follow-ups:
- After scan: "Evaluate top candidate" / "Add to watchlist"
- After position check: "Trail stops" / "Check earnings dates"
- After performance: "Explain worst trade" / "Run weekly review"

## Session Sidebar

### Session List
- Grouped by: Today, Yesterday, This Week, Older
- Each entry shows: title (auto-generated), timestamp, preview
- Click to load session
- Delete session (with confirmation)
- Pin important sessions

### Session Metadata
- Created: timestamp
- Last active: timestamp
- Messages: count
- Agent model: version
- Mode: PAPER / LIVE

## Theming

### CSS Custom Properties (following portal pattern)
```css
--bg-primary:    /* main background */
--bg-secondary:  /* card background */
--text-primary:  /* main text */
--text-secondary: /* muted text */
--accent:        /* interactive elements */
--accent-hover:  /* hover state */
--border:        /* borders */
--error:         /* error states */
--warning:       /* warning states */
--success:       /* success states */
```

### Dark Mode
- System preference detection
- Manual toggle
- Persistent preference

### Trading-Specific Colors
- PAPER mode: blue accent throughout
- LIVE mode: amber/gold accent (visually distinct)
- Profit: green text
- Loss: red text
- Neutral: gray text

## Accessibility

- Keyboard navigation for all interactive elements
- Screen reader support via aria labels
- Focus management during streaming
- High contrast mode support
- Reduced motion preference respected

## Verification

- Messages render correctly during streaming (no flicker, no lost text)
- Tool call cards transition cleanly from running to complete
- WebSocket reconnection works without losing context
- Session persistence across page refresh
- PAPER/LIVE mode label always visible in chat interface
- Agent cannot submit orders through chat (approval gateway only)
- Error states are recoverable without losing conversation
- Reasoning blocks are collapsible and don't overwhelm the thread
- Rich tool cards link to correct dashboard pages
- Suggested prompts are contextually relevant
- Session list loads without blocking the main thread
