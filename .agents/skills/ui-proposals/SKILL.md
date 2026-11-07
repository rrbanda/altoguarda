---
name: ui-proposals
description: >
  Change the proposals queue at /proposals, including tabs, approve, reject,
  delete, the manual create form, and the analysis panel. Requirements AR-F06
  and AR-F08. /approvals only redirects here.
---

# Proposals UI

Route `/proposals`. Page `web/src/app/(dashboard)/proposals/page.tsx` wraps `ProposalsPageInner` in `Suspense` because it reads `useSearchParams`. `/approvals` redirects to `/proposals?tab=pending`. Do not rebuild `/approvals`. Requirements AR-F06 and AR-F08.

## Procedure

1. Tabs are `pending`, `approved`, `rejected`, `all`. The URL `tab` param sets the initial tab. `id` highlights a proposal and chooses the tab from its status: `PENDING` → pending, `APPROVED` or `EXECUTED` → approved, `REJECTED`, `EXPIRED`, `INVALIDATED`, or `BLOCKED` → rejected, otherwise all.
2. Cards show entry, stop in `text-loss`, target in `text-profit`, quantity, risk, risk percent, and reward-to-risk. Heat uses `HeatBar`. Expiry uses `ExpiryCountdown`. These numbers are the proposal payload, not a fill.
3. Approve and reject call the proposal APIs and then `mutate`. Failures use `toast` from `sonner`. Delete goes through `DeleteConfirmDialog` and only when `canDelete` allows that status.
4. `CreateProposalForm` is a manual create path on this page. It posts a proposal. It does not approve it and does not call the broker. Stop and target fields use loss and profit text color. Reward-to-risk is profit at or above 2, neutral from 1.5 up to 2, and loss below 1.5. That coloring is a display hint, not a risk-gate decision.
5. `AnalysisPanel` shows analysis already stored on the proposal. It does not start a new Analysis run.
6. Empty and loading use `EmptyState` and `ProposalCardSkeleton`. An error is not an empty queue.

## Files

`proposals/page.tsx`, `components/proposals/AnalysisPanel.tsx`, `use-proposals.ts`. Approval policy stays on the server. The UI must not auto-approve.
