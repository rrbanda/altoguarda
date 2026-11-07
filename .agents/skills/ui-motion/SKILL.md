---
name: ui-motion
description: >
  Change motion on Altoguarda screens. Use when adding a transition, a live
  progress treatment, or an Analysis stage animation. Keyframes live in
  globals.css and analysis-stage.css. framer-motion is a dependency. Prefer
  the CSS classes the screens already use.
---

# Motion

## Shared keyframes

Defined in `web/src/app/globals.css`: `animate-shimmer`, `animate-fade-up`, `animate-soft-pulse`, `animate-count-up`, `animate-progress`, `animate-float-1` through `animate-float-3`, `animate-persona-working`, `animate-chart-draw`, `animate-pulse-wave`, `animate-ticker-scroll`. Overview tab content uses `animate-fade-up`. The live mode badge uses `animate-soft-pulse`. Watchlist `IN_ZONE` uses Tailwind `animate-pulse`.

`framer-motion` is installed. Do not add it to a page that only needs one of these classes. Use it only when a component already imports it.

## Analysis stage

`web/src/app/(dashboard)/analysis/analysis-stage.css` is imported only by the Analysis page. Classes include the stage modifiers for empty and the progress bar used by `BriefLive`. Live progress is a checklist and one ephemeral line. Do not add a looping persona animation as the primary live view. `animate-persona-working` remains in the global CSS from the older stage. Do not put it back on the first viewport.

Verdict appearance and tab changes stay short. No perpetual idle pulse on the brief.

## Rules

1. Motion explains a change: tab switch, scan progress, live analysis, a new toast. It does not decorate static numbers.
2. Profit and loss glows (`--glow-profit`, `--glow-loss`) are for P&L, not for navigation.
3. A status that animates still has a text label. See `ui-accessibility`.
4. Do not add a new `@keyframes` block if an existing class covers the same fade, shimmer, or pulse.
5. Keep Analysis keyframes in `analysis-stage.css`, not in `globals.css`, so other routes do not pay for them.
