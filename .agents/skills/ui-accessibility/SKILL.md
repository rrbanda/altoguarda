---
name: ui-accessibility
description: >
  Keep Altoguarda UI keyboard and screen-reader behavior. Use when adding a
  control, dialog, tab list, chart, or live region. Follow the labels already
  on the shell, Analysis, and chat. Do not ship a control that only a mouse
  can use.
---

# Accessibility

Match the patterns already in the app. Do not invent a second focus style.

## Shell

Sidebar nav is `aria-label="Main navigation"`. The collapse control is `aria-label` Expand sidebar or Collapse sidebar. Collapsed links sit inside `Tooltip`. The header health dot and icon buttons use `Tooltip` for the name. Icon-only buttons need that name. Do not leave a lucide icon as the only label.

## Analysis

Archive is `aria-label="Recent analysis runs"`. Evidence tabs use `role="tablist"` and `role="tab"` with `aria-selected`. Levels group is `aria-label="Suggested levels"`. The live block for a blocked Draft Plan uses `role="status"`. The ticker field is `aria-label="Ticker symbol"` and its id is `analysis-ticker-input`. Keyboard is `/` to focus that field, arrows to move the archive, Tab across phases that have data. Ignore those shortcuts when the event target is an input, textarea, or contenteditable. Progress decoration is `aria-hidden`.

## Chat

Composer send is `aria-label="Send message"`. Stop is `aria-label="Stop reply"`. New chat is `aria-label="New chat"`. The log is `aria-label="Conversation"`. A polite live region exists for thread updates. Keep it. Do not put the mode footer only in color. The word PAPER or LIVE is in the text.

## Dialogs and menus

Reject, delete, and the live-mode confirmation use the existing dialog components. Focus moves into the dialog and returns on close. Escape closes confirmations that already listen for it. A destructive confirm names the symbol.

## Charts and color

Do not use profit green versus loss red as the only distinction for a status that also has a text label. Charts need a text summary the parent already shows (stat cards, price labels). `Sparkline` is decorative next to a number. If a chart is the only source of a value, add a visually available number, not a title attribute alone.

## Motion

Respect the reduced-motion behavior you add in the same change. `ui-motion` lists the keyframes. A pulse on IN ZONE is status, and the word IN ZONE is still in the badge.
