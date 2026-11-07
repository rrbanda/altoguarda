---
name: ui-settings
description: >
  Change the settings page at /settings. Use for the account block, the server
  mode chip, the read-only strategy numbers, and the notification rows.
  The page displays configuration. It does not switch trading mode.
---

# Settings UI

Route `/settings`. Page `web/src/app/(dashboard)/settings/page.tsx`. Account data is `useAccount`. Mode is `useSWR("/api/settings/mode")`. Strategy numbers come from the config SWR call in that file.

## Procedure

1. The mode chip reads `modeData.mode`, then account mode, then the string `PAPER`. Style `PAPER` with the blue classes already on the chip and every other value with the red classes already on the chip. This chip is not a button. Do not wire it to `ModeBadge` or `localStorage`.
2. Broker and masked account id come from the mode payload, with account-hook fallbacks. Do not render a full account id. The API already masks it.
3. Strategy rows are max positions, heat, daily loss, drawdown, default risk per trade, and strategy version. Format percents with `formatConfigPct`. Missing values stay the em dash. Do not add inputs. Live strategy lock and paper tuning are agent skills, not this form.
4. Notification rows are `ToggleRow` with `checked={true}` and `pointer-events-none`. Quiet hours are the fixed label `9 PM – 7 AM`. They do not load or save preferences. Do not make them look interactive until a real preferences API is the task.
5. Loading is `SettingsLoadingSkeleton`. Error uses `EmptyState`. Do not show PAPER as a successful mode when the mode request failed. Show the error.

## Files

`settings/page.tsx`, `use-account.ts`, `web/src/app/api/settings/mode/route.ts`. Kill switch is `POST /api/settings/kill-switch` and is not a control on this page today. Adding it is an AR-F11 emergency change, not a settings restyle.
