# As built: the desk

Status: **As built.** Product pages: [the manual](../manual/README.md). This page is the UI architecture a coding agent should follow.

The desk is a Next.js App Router application in `web/`. Every route except `/login` is a child of `web/src/app/(dashboard)/` and renders inside the shell: sidebar, command palette, and health dot.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"16px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef api fill:#0F766E,stroke:#134E4A,color:#FFFFFF,stroke-width:3px
  Browser(["Browser"])
  Shell["Dashboard shell"]
  Pages["Route pages"]
  Hooks["SWR hooks"]
  API["Same-origin /api"]

  Browser ==> Shell
  Shell ==> Pages
  Pages ==> Hooks
  Hooks ==> API


  class Browser you
  class Shell,Pages web
  class Hooks,API api

  linkStyle 0 stroke:#1D4ED8,stroke-width:3px
  linkStyle 1 stroke:#059669,stroke-width:3px
  linkStyle 2 stroke:#0F766E,stroke-width:3px
  linkStyle 3 stroke:#0F766E,stroke-width:3px
```

The client fetches with SWR through `web/src/lib/hooks`. `fetcher` throws on a non-2xx response. A failed request renders an error state. It does not render an empty list.

## What the browser is allowed to decide

The browser renders server state and sends intents: approve, reject, acknowledge, kill switch, draft plan. It does not hold broker keys. It does not set `TRADING_MODE`. Settings reads `GET /api/settings/mode` and shows `serverControlled`.

Chat is an Assistant UI thread. It is not a second approval API.

## Routes

| Route | File | Notes |
|-------|------|--------|
| `/` | `(dashboard)/page.tsx` | Command center. Not a set of overview tabs |
| `/chat` | `chat/page.tsx` | Agent thread |
| `/discover` | `discover/page.tsx` | Three columns. Qualified may be stored as `WATCHLIST` |
| `/watchlist` | `watchlist/page.tsx` | Buy-point list |
| `/proposals` | `proposals/page.tsx` | Approve and reject |
| `/approvals` | `approvals/page.tsx` | Redirects to `/proposals?tab=pending` |
| `/orders` | `orders/page.tsx` | All, Active, Filled, Cancelled |
| `/positions` | `positions/page.tsx` | Open book, stop-to-target bar |
| `/risk` | `risk/page.tsx` | Regime, breakers, kill switch |
| `/pipeline` | `pipeline/page.tsx` | Activity feed |
| `/analysis` | `analysis/page.tsx` | Decision brief. UI is `components/analysis/` |
| `/performance` | `performance/page.tsx` | Closed-trade stats and charts |
| `/alerts` | `alerts/page.tsx` | Inbox |
| `/briefings` | `briefings/page.tsx` | Five briefing types |
| `/reflections` | `reflections/page.tsx` | `components/reflections/ReflectionsDesk` |
| `/journal` | `journal/page.tsx` | Redirects to `/reflections` |
| `/health` | `health/page.tsx` | Services, freshness, heartbeats |
| `/audit` | `audit/page.tsx` | Filter, payload, Verify Chain |
| `/settings` | `settings/page.tsx` | Read-only account, mode, and strategy |
| `/login` | `app/login/page.tsx` | Outside the shell |

There is no `/replay` page. Do not add one for AR-F16 unless that requirement is in scope. AR-F15 has no page.

## Screen states

Loading uses the shared skeleton. Empty states say what is missing and, where the page already has one, link to the next step. Discover keeps the selected candidate id and re-reads the row from the latest lists. Analysis states are idle, live, complete, and failed. Live phases are technical, fundamental, sentiment, news, debate, and risk.

## Where the visual system lives

Tailwind and Radix primitives. Charts in the performance views are Recharts. Motion, when a screen uses it, is in the component that owns the screen. Development skills for each surface live under `.agents/skills/ui-*` and the matching `.claude/skills/ui-*` copies. Those skills are for people changing the UI. They are not the product manual.
