---
name: web-ui-shell
description: >
  Altoguarda web shell as built: root providers, dashboard frame, tokens,
  theme, and the two trading-mode flags. Use when changing layout, header,
  sidebar, command palette, globals.css, or any mode badge.
---

# Web UI shell, as built

Read this before editing chrome. The route catalog is [web-ui-surfaces](../web-ui-surfaces/SKILL.md). The change procedure is [ui-ux](../ui-ux/SKILL.md).

## Frame

`web/src/app/layout.tsx` wraps every page:

`ThemeProvider` → `TooltipProvider` → `AuthProvider` → `TradingModeProvider` → page, plus a Sonner toaster at bottom-right.

The `<html>` element is given `className` including `dark` and `suppressHydrationWarning`. Fonts are Geist and Geist Mono via `next/font`.

`web/src/app/(dashboard)/layout.tsx` is the authenticated frame. It is a client component. It renders `CommandPalette`, `Header`, `Sidebar`, and a `main` offset by `--header-height` (56px) and either `--sidebar-width` (240px) or `--sidebar-collapsed-width` (64px). Collapse state is React state on that layout, not the URL. There is no `middleware.ts`. Unauthenticated API calls fail in `fetcher` and may send the browser to `/login` only when both `/api/auth/me` and `/api/auth/session` show no user. Logout always goes to `/login`.

`/login` is outside the dashboard group, so it does not get the sidebar.

## Header

`web/src/components/shell/Header.tsx`

Left: tile **RB**, wordmark **Altoguarda**, `HealthDot` from `useHealth()` mapped in the dashboard layout (`UP`→`HEALTHY`, `DOWN`→`DOWN`, `DEGRADED`→`DEGRADED`, else `UNKNOWN`), `ModeBadge`, `AgentStatusButton`.

Right: command-palette hint that dispatches ⌘K, theme button, alerts link with unread count, user menu (settings, logout).

`/chat` adds a second bar for history and the Agent title. It does not repeat `AgentStatusButton` or `ModeBadge`. Those stay on the shell header.

## Navigation

`Sidebar` `navItems` in `web/src/components/shell/Sidebar.tsx`, in order:

Overview `/`, Discover `/discover`, Analysis `/analysis`, Watchlist `/watchlist`, Proposals `/proposals`, Orders `/orders`, Positions `/positions`, Performance `/performance`, Reflections `/reflections`, then a separator, Risk `/risk`, Health `/health`, Alerts `/alerts` (unread badge), Briefings `/briefings`, Audit Trail `/audit`, Settings `/settings`. Agent Chat `/chat` is a footer link, not a `navItems` row.

Active state: `/` is exact. Every other item uses `pathname.startsWith`. Collapsed mode shows tooltips.

`CommandPalette` (`cmdk`, ⌘K) lists Overview, Discover, Watchlist, Proposals, Proposals pending, Orders, Positions, Performance, Reflections, Risk, Health, Alerts, Briefings, Settings, Agent Chat. It does not list Analysis or Audit. It also toggles theme.

## Tokens

All color is in `web/src/app/globals.css`. Tailwind v4 `@theme inline` maps `--color-background`, `foreground`, `card`, `muted`, `accent`, `border`, `profit`, `loss`, `paper-mode`, `live-mode`, and regime colors onto those CSS variables.

`:root` is the light palette. `.dark` and `prefers-color-scheme: dark` (when `html` is not `.light`) share the dark palette. Default theme in `ThemeProvider` is `dark`. Accent is indigo (`#6366f1` light, `#818cf8` dark). Paper raw token is indigo. Live raw token is amber `#f59e0b`.

`[data-trading-mode="live"]` only recolors `--border-focus` to the live token. It does not change data.

Profit and loss glows exist as `--glow-profit` and `--glow-loss`. Use them for P&L, not for navigation.

## Two mode flags

Do not treat these as one value.

| Source | What it is | Who reads it |
|--------|------------|----------------|
| `TRADING_MODE` env, `GET /api/settings/mode` | Server execution mode. Anything other than `LIVE` is stored as PAPER by `getServerTradingMode`. | Settings page, Analysis Draft Plan |
| `TradingModeProvider` key `altoguarda-trading-mode` | Browser flag. `ModeBadge` is a button that calls `requestModeChange`. Confirming live writes `LIVE` to `localStorage`. Hydration restores stored `LIVE`. | Header badge, chat page badge, `ChatThread` footer |
| `useAuth().mode` | From `/api/auth/me` for a legacy session. The OAuth branch in `AuthProvider` sets `mode: "PAPER"` and ignores the server mode. | Not the execution mode |

Changing the badge does not change the account. A UI task must not wire the badge to `TRADING_MODE`. Settings renders the server mode and does not offer a switch. Notification rows on Settings pass a hardcoded `checked={true}` into a switch with `pointer-events-none`. They do not persist.

## Theme

`useTheme()` in `web/src/providers/ThemeProvider.tsx`. Header toggles light and dark through `setTheme`. Keep new surfaces on semantic classes (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `text-accent`) so both themes work. The dashboard layout does not branch on theme.

## Editing rules

- Shell changes are visible on every dashboard route. Check Overview and `/chat` after a header or sidebar edit.
- Add a page to `navItems` and `PAGES` together when the task is "add a destination".
- Do not replace the RB mark or the Altoguarda wordmark unless the issue says to.
- Do not add a second toaster or a second tooltip provider.
