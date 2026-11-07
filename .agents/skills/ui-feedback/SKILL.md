---
name: ui-feedback
description: >
  Use Altoguarda loading, empty, and error patterns. Use whenever a screen
  gains a new async state. Shared pieces are Skeleton, EmptyState, and sonner
  toasts. An empty list and a failed request are different.
---

# Loading, empty, and error

Use this with the surface skill for the route you are changing.

## Loading

`web/src/components/ui/Skeleton.tsx` exports `Skeleton`, `CardSkeleton`, and `TableRowSkeleton`. Match the shape of the loaded content. Pages that already have a named skeleton (`PerformanceLoadingSkeleton`, `RiskLoadingSkeleton`, `HealthLoadingSkeleton`, `BriefingsLoadingSkeleton`, `ProposalCardSkeleton`, `AlertRowSkeleton`, `AnalysisPageSkeleton`) should extend that skeleton rather than add a spinner in the corner.

Overview treats loading as true while account, positions, risk, or alerts are loading. Do not paint partial P&L beside a skeleton for the same number.

## Empty

`web/src/components/ui/EmptyState.tsx` takes `icon`, `title`, `description`, optional `actionLabel` and `actionHref`, optional secondary link, `mood` (`neutral`, `info`, `success`, `waiting`), and `compact`. The action is a link, not a broker call.

Write the description for the missing data. Orders and positions already say the rows appear after a proposal is approved. Briefings name the Hermes schedule. Keep that kind of sentence. Do not use `mood="success"` for an empty book.

## Error

Hooks return `error` from SWR. `fetcher` throws `ApiError` with `status`. Render `EmptyState` or an inline error with `error.message`. Do not catch and show the empty copy.

Toasts are `sonner`, mounted once in `web/src/app/layout.tsx` at bottom-right. Analysis and proposals call `toast.error` and `toast.success`. Do not mount another toaster. A 401 is handled inside `fetcher`. It sends the browser to `/login` only when both `/api/auth/me` and `/api/auth/session` show no user. Do not add a second redirect on every 401.

## Freshness

`TimeAgo` and `FreshnessIndicator` show age. Use them for quotes, health checks, and audit times. Stale data stays visible with its age. Do not replace a stale quote with a guessed price.
