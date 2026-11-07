---
name: ui-shell
description: >
  Application shell, navigation, layout system, and shared UI
  infrastructure for the Altoguarda web application. Defines the
  persistent chrome (sidebar, header, mode badge), routing structure,
  responsive breakpoints, theme system, WebSocket connection management,
  error boundaries, and loading states shared across all dashboard pages.
  Every other dashboard skill renders inside this shell.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Shell, Navigation, Layout, Theme, WebSocket, Trading, Swing-Trading]
    related_skills: [dashboard-overview, agent-chat-interface, dashboard-health]
---

# UI Shell & Navigation

**This skill defines the outer frame that every dashboard page renders
within. It is NOT a page itself — it is the persistent infrastructure.**

## Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Framework | Next.js 14+ (App Router) | Server/client rendering, API routes |
| UI Library | @assistant-ui/react | Agent chat primitives |
| AI SDK | @ai-sdk/react | useChat hook, streaming |
| Styling | Tailwind CSS | Utility-first styles |
| Components | Radix UI | Accessible primitives |
| Icons | Lucide React | Consistent icon set |
| Charts | Recharts or Lightweight Charts | Trading charts |
| State | React Context + SWR | Server state + real-time |
| WebSocket | Native WebSocket | Hermes connection |
| Auth | Session-based | Cookie + ticket auth |

## Application Layout

```
┌────────────────────────────────────────────────────────────┐
│ HEADER BAR (persistent)                                    │
│ ┌──────┐  Altoguarda    [PAPER]           🔔 3    👤 User │
│ │ Logo │               ▲ mode badge      alerts  avatar   │
│ └──────┘                                                   │
├──────────┬─────────────────────────────────────────────────┤
│          │                                                 │
│ SIDEBAR  │  PAGE CONTENT                                   │
│ (nav)    │  (rendered by specific dashboard skill)          │
│          │                                                 │
│ Overview │                                                 │
│ Discover │                                                 │
│ Watchlist│                                                 │
│ Proposals│                                                 │
│ Approvals│                                                 │
│ Orders   │                                                 │
│ Positions│                                                 │
│ Perform. │                                                 │
│ Journal  │                                                 │
│ Risk     │                                                 │
│ Health   │                                                 │
│ Replay   │                                                 │
│ ──────── │                                                 │
│ Alerts   │                                                 │
│ Briefings│                                                 │
│ Settings │                                                 │
│ ──────── │                                                 │
│ 💬 Agent │ (opens chat panel)                              │
│          │                                                 │
└──────────┴─────────────────────────────────────────────────┘
```

## Header Bar

### Persistent Elements
- **Logo**: Altoguarda brand mark (click → Overview)
- **Mode Badge**: `PAPER` (blue) or `LIVE` (amber/gold)
  - Always visible, never hidden
  - Cannot be changed from UI (requires config change)
  - Tooltip: "Trading mode: PAPER — using simulated account"
- **Alert Badge**: unread alert count (links to Alerts page)
- **User Avatar**: account dropdown (settings, logout)
- **System Health Indicator**: small dot (green/yellow/red) next to logo
  showing overall system health without navigating to Health page

### Mode Badge Rules (per AGENTS.md)
- PAPER: blue background, white text "PAPER"
- LIVE: amber background, black text "LIVE"
- LIVE badge must be visually impossible to confuse with PAPER
- Mode is set by server configuration, NOT by user toggle
- No UI control exists to switch modes

## Sidebar Navigation

### Route Structure (Next.js App Router)

```
app/
├── (dashboard)/
│   ├── layout.tsx         ← Shell layout (sidebar + header)
│   ├── page.tsx           ← Overview (dashboard-overview)
│   ├── discover/
│   │   └── page.tsx       ← Discovery (dashboard-discovery)
│   ├── analysis/
│   │   └── page.tsx       ← Decision Brief (dashboard-analysis)
│   ├── watchlist/
│   │   └── page.tsx       ← Watchlist (part of discovery)
│   ├── proposals/
│   │   └── page.tsx       ← Trade proposals
│   ├── approvals/
│   │   └── page.tsx       ← Approval queue (dashboard-approval)
│   ├── orders/
│   │   └── page.tsx       ← Orders (dashboard-orders)
│   ├── positions/
│   │   └── page.tsx       ← Positions (dashboard-positions)
│   ├── performance/
│   │   └── page.tsx       ← Performance (dashboard-performance)
│   ├── journal/
│   │   └── page.tsx       ← Journal (dashboard-journal)
│   ├── risk/
│   │   └── page.tsx       ← Risk (dashboard-risk)
│   ├── health/
│   │   └── page.tsx       ← Health (dashboard-health)
│   ├── audit/
│   │   └── page.tsx       ← Audit trail (dashboard-audit)
│   ├── replay/
│   │   └── page.tsx       ← Replay (dashboard-replay)
│   ├── alerts/
│   │   └── page.tsx       ← Alerts (dashboard-alerts)
│   ├── briefings/
│   │   └── page.tsx       ← Briefings (dashboard-briefing)
│   └── settings/
│       └── page.tsx       ← Settings (read-only config)
├── (chat)/
│   ├── layout.tsx         ← Chat layout
│   └── page.tsx           ← Agent chat (agent-chat-interface)
└── api/
    ├── chat/
    │   └── route.ts       ← Hermes WebSocket relay
    ├── portfolio/
    │   └── route.ts       ← Portfolio data API
    └── health/
        └── route.ts       ← Health check API
```

### Navigation State
- Active page highlighted in sidebar
- Badge counts on relevant items (Approvals: pending count, Alerts: unread)
- Collapsed mode for small screens (icon-only sidebar)

## WebSocket Connection Management

### Connection Lifecycle
1. On app mount: establish WebSocket to Hermes
2. Authenticate with session ticket
3. Subscribe to real-time events:
   - Quote updates for held positions
   - Order state changes
   - Alert notifications
   - Reconciliation results
4. On disconnect: exponential backoff reconnection
5. On page visibility change: reconnect if hidden > 5 minutes

### Connection State UI
- Connected: green dot in header
- Reconnecting: yellow dot with pulse animation
- Disconnected: red dot with "Reconnecting..." tooltip
- After 3 failed reconnections: banner with manual "Reconnect" button

### Data Flow
```
Hermes WS → WebSocket Provider (React Context)
           → Event dispatcher
           ├→ Quote updates → Position components
           ├→ Order events → Order/position components
           ├→ Alerts → Alert badge + toast notifications
           └→ Chat events → Agent chat thread
```

## Shared Components

### Loading States
- Skeleton loaders matching page structure (not generic spinners)
- Progressive: show data as it arrives, don't wait for all
- Stale-while-revalidate: show cached data with "Updating..." indicator

### Error Boundaries
- Page-level error boundary: shows error message, "Retry" button
- Component-level: individual cards can fail without taking down the page
- Network error: "Unable to reach server" with retry
- Auth error: redirect to login

### Toast Notifications
- Position: top-right
- Auto-dismiss: 8 seconds (info), persistent (error/critical)
- Types: success (green), warning (yellow), error (red), info (blue)
- Click: navigate to relevant page
- Stack: max 3 visible, queue the rest

### Data Freshness Indicators
Every data-showing component includes:
- Last updated timestamp
- Freshness color: green (< threshold), yellow (approaching), red (stale)
- Click: "Last updated X seconds ago"

### Empty States
Each page has a meaningful empty state:
- No positions: "No open positions. Visit Discover to find opportunities."
- No alerts: "All clear. No pending alerts."
- No journal entries: "Start your journal after your first trade."

## Responsive Design

### Breakpoints
| Breakpoint | Width | Layout |
|-----------|-------|--------|
| Mobile | < 640px | No sidebar, bottom nav, stacked cards |
| Tablet | 640-1024px | Collapsed sidebar (icons), 2-column |
| Desktop | 1024-1440px | Full sidebar, 3-column where needed |
| Wide | > 1440px | Full sidebar, expanded panels |

### Mobile Adaptations
- Bottom tab bar replaces sidebar
- Swipe between pages
- Cards stack vertically
- Charts resize to single-column
- Agent chat is full-screen overlay

## Theme System

### CSS Custom Properties
```css
:root {
  /* Backgrounds */
  --bg-primary: #ffffff;
  --bg-secondary: #f8fafc;
  --bg-tertiary: #f1f5f9;
  --bg-card: #ffffff;

  /* Text */
  --text-primary: #0f172a;
  --text-secondary: #64748b;
  --text-muted: #94a3b8;

  /* Trading-specific */
  --color-profit: #16a34a;
  --color-loss: #dc2626;
  --color-neutral: #6b7280;
  --color-paper-mode: #3b82f6;
  --color-live-mode: #f59e0b;

  /* Regime colors */
  --color-risk-on: #16a34a;
  --color-moderate: #f59e0b;
  --color-cautious: #f97316;
  --color-off: #dc2626;

  /* Interactive */
  --accent: #3b82f6;
  --accent-hover: #2563eb;
  --border: #e2e8f0;
  --border-focus: #3b82f6;
}

.dark {
  --bg-primary: #0f172a;
  --bg-secondary: #1e293b;
  /* ... inverted values */
}
```

### Dark Mode
- System preference detection (`prefers-color-scheme`)
- Manual toggle in settings
- Persistent in localStorage
- No flash on page load (SSR-aware)

## Authentication

### Session Flow
1. User authenticates (method TBD — see DEC-14)
2. Server creates session with HTTP-only cookie
3. Session includes: user ID, account mode (PAPER/LIVE), permissions
4. Hermes ticket obtained from session for WebSocket auth
5. Session refresh before expiry

### Authorization
- Read-only by default
- Trading actions require active session
- LIVE mode actions require elevated session (Ed25519 key)
- Config changes require owner role

## Performance

### Core Web Vitals Targets
- LCP < 2.5s (first meaningful paint)
- FID < 100ms (input responsiveness)
- CLS < 0.1 (layout stability)

### Optimization
- Server components for static chrome (sidebar, header)
- Client components only where interactivity needed
- SWR for data fetching with deduplication
- WebSocket for real-time updates (no polling)
- Chart lazy loading (only render visible charts)
- Image optimization (logos, avatars)

## Accessibility

### Standards
- WCAG 2.1 AA compliance target
- Semantic HTML (nav, main, aside, header)
- Keyboard navigation for all interactive elements
- Focus management during page transitions
- Screen reader announcements for real-time updates
- High contrast mode support
- Reduced motion preference

### Trading-Specific Accessibility
- Color is never the ONLY indicator (icons + text + color)
- Profit/loss uses shapes in addition to red/green
- Critical alerts have audio cue option
- Mode badge has aria-label: "Trading mode: PAPER"

## Verification

- Mode badge (PAPER/LIVE) renders on every page
- Navigation highlights correct active page
- WebSocket reconnects automatically after disconnect
- Error boundaries prevent full-page crashes
- Dark mode persists across sessions
- Mobile layout is usable for all critical functions
- Loading states prevent layout shift
- All interactive elements are keyboard accessible
- No credentials or sensitive data in client-side state
- Auth session expires correctly and redirects to login
