---
name: ui-ux
description: >
  Change Altoguarda web UI and UX the way the app is actually built. Use for
  any page, layout, styling, empty state, or client data flow under web/src.
  Follow this before editing components. As-built shell and routes live in
  the sibling skills web-ui-shell and web-ui-surfaces.
---

# UI and UX development

This is a coding-agent skill. It is not a Hermes trading skill. Trading procedures stay in `product-skills/`. Those dashboard files describe an intended trading surface and disagree with the app in places. When they disagree, the files under `web/src` win for implementation. API, database, and broker work starts at `be-backend`.

Read [web-ui-shell](../web-ui-shell/SKILL.md) and [web-ui-surfaces](../web-ui-surfaces/SKILL.md), then the one surface skill for the route:

| Route or concern | Skill |
|------------------|--------|
| `/` | `ui-overview` |
| `/discover` | `ui-discover` |
| `/analysis` | `ui-analysis` |
| `/watchlist` | `ui-watchlist` |
| `/proposals`, `/approvals` | `ui-proposals` |
| `/orders` | `ui-orders` |
| `/positions` | `ui-positions` |
| `/performance` | `ui-performance` |
| `/reflections`, `/journal` | `ui-reflections` |
| `/risk` | `ui-risk` |
| `/health` | `ui-health` |
| `/alerts` | `ui-alerts` |
| `/briefings` | `ui-briefings` |
| `/audit` | `ui-audit` |
| `/settings` | `ui-settings` |
| `/chat` | `ui-chat` |
| `/login` | `ui-login` |
| Charts | `ui-charts` |
| Loading, empty, error | `ui-feedback` |
| Keyboard and names | `ui-accessibility` |
| Animation | `ui-motion` |

## When this applies

Any change to `web/src/app`, `web/src/components`, `web/src/providers`, `web/src/lib/hooks`, or `web/src/app/globals.css`.

## SDLC for one UI change

Work one requirement. Do not restyle the whole app in passing.

1. Name the requirement. Use the PRD id when the surface has one (AR-F01 through AR-F16). If the issue has no id, say so and do not invent acceptance criteria.
2. Open the current page and its components from [web-ui-surfaces](../web-ui-surfaces/SKILL.md). Read them. Do not recreate a screen from `product-skills/dashboard/`.
3. State the design impact in the change: which route, which states (loading, empty, error, ready), and whether server `TRADING_MODE` or the browser mode flag is involved.
4. Keep the change inside that surface. Shared shell edits belong in `components/shell` and must be checked on Overview and one other page.
5. Add or update a test only where the repo already tests that behavior. Do not add a new test framework.
6. Verify the changed flow in the browser: load, act, and check the empty and error states that the component already has. The dev server is `npm run dev` in `web/` on port 3456.
7. In the handoff, list the requirement id, files, what was verified, and any owner decision still open. Do not claim a live order was placed.

Next.js in this repo is the version in `web/package.json`. Read `web/AGENTS.md` and the matching doc under `web/node_modules/next/dist/docs/` before using a Next API.

## Implementation rules taken from the code

- Pages in `web/src/app/(dashboard)/` sit inside the dashboard layout. Do not add a second app header unless the page is `/chat`, which already adds its own bar under the shell header.
- Prefer the existing hook in `web/src/lib/hooks` and `fetcher` from `web/src/lib/api/fetcher.ts`. A new `fetch` in a page is how `/audit` and `/settings` work today. Match the neighboring page. Do not introduce a second data library.
- Use `Card`, `Skeleton`, `EmptyState`, and `TimeAgo` from `web/src/components/ui` when the page already does. Toasts are `sonner`, mounted in the root layout, bottom-right.
- P&L uses profit and loss colors (`text-profit`, `text-loss`, and the `--color-profit-raw` / `--color-loss-raw` tokens). Interactive chrome uses `accent`. Do not use profit green as a button color.
- A new route needs a `page.tsx`, a `Sidebar` `navItems` entry, and a `CommandPalette` `PAGES` entry. Analysis and Audit are on the sidebar and absent from the command palette. That split is current. Fix it only when the task is navigation.
- `/approvals` redirects to `/proposals?tab=pending`. `/journal` redirects to `/reflections`. Do not rebuild those pages.
- Draft Plan, approve, and order buttons must not look like the same action. Analysis copy has to say a proposal is created and an order is not sent.
- Do not add a control that writes `TRADING_MODE`. The header badge is not that control. See the shell skill.
- Do not put broker secrets, full account ids, or live order payloads into components, fixtures, or screenshots in the PR.

## What not to copy

`product-skills/dashboard/*` is the trading-agent UI brief. Use it to understand intent. Implement from `web/src` and the feature spec for that id. Known drift is listed in the shell and surfaces skills. Do not "correct" drift unless the issue asks for that correction.

## Done

The changed route renders its loading, empty, and ready states. Navigation still highlights the route. Server mode and the header badge were not confused. The handoff names the requirement and the files.
