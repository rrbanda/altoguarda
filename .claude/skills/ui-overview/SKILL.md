---
name: ui-overview
description: >
  Change the Altoguarda home screen at /. Use when editing Overview tabs,
  the status strip, or the portfolio, orders, risk, briefings, and activity
  panels on the landing page. AR-F01 and the home summary of AR-F11, AR-F12, AR-F13.
---

# Overview UI

Route `/`. Page `web/src/app/(dashboard)/page.tsx`. Frame `components/overview/OverviewShell.tsx`. Procedure for any UI edit is `ui-ux`. This page is a summary. Full lists stay on their own routes.

## Procedure

1. Read the page mapper before changing a card. Broker positions are adapted in the page. Missing setup, stop, and target are filled with display defaults: setup `VCP`, stop 7% under average entry, target 20% above. Those defaults are not broker-confirmed levels. Do not label them as fills or as the protective order.
2. Loading is the union of account, positions, risk, and alerts. If any of those errors, show the error state. Do not render an empty portfolio over a failed request.
3. Pending-proposal count comes from `useProposals({ status: "PENDING" })`. Alerts on this page use `useAlerts({ limit: 20 })`.
4. Tabs are local state, default `portfolio`, not the URL. Ids: `portfolio`, `orders`, `risk`, `briefings`, `activity`. Labels hide below the `sm` breakpoint. Icons stay. A badge renders only when the count is greater than zero.
5. Tab bodies: `PortfolioTab`, `OrdersTab`, `RiskTab`, `BriefingsTab`, `ActivityTab`. `StatusStrip` sits above the shell. Switching tabs remounts content via `key={activeTab}` and `animate-fade-up`.
6. P&L on cards uses profit and loss colors. Tab chrome uses accent. Do not add an approve or order button on this page. Send the trader to `/proposals`, `/orders`, or `/positions`.

## Files

`page.tsx`, `components/overview/*`, hooks `use-account`, `use-positions`, `use-risk`, `use-alerts`, `use-proposals`. The Risk tab is not the `/risk` page. Edit both only when the task says both.
