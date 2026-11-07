# Trade Proposals

Status: **As built.** Route: `/proposals`. Requirements: AR-F06, AR-F08.

A proposal is the exact plan: symbol, side, quantity, entry, stop, target, and the risk picture. The list is a stack of short rows so several proposals stay on screen. The page scrolls inside the list.

## What you see

Tabs: Pending, Approved, Rejected, and All. Approved includes executed proposals. Rejected includes expired, invalidated, and blocked.

Each pending row shows the identity, prices, size, risk, and reward-to-risk, plus Approve and Reject. A linked analysis opens beside the row when the proposal came from a brief. You can delete a proposal that is not approved.

`/approvals` redirects here with the pending tab selected.

## What the buttons do

Approve calls the approval route. The server runs [entry preflight](../how-an-entry-is-allowed.md), including a live broker quote, then submits. Reject records the no. If the gate is closed, the regime is OFF, or the quote is stale, Approve fails and the order is not sent.

Draft Plan on Analysis creates a proposal from a brief. The discover evaluation job can do the same for up to three Actionable names with a completed BUY or STRONG_BUY brief from the last seven days. This screen does not re-run the brief. Approval is still required here, or by the paper auto-approve job when that job is on.

## What it will not do

The agent cannot press Approve from chat. When `PAPER_AUTO_APPROVE=true` and the server mode is PAPER, the web process approves pending proposals whose source is `discover_auto_propose`, after a short delay, and the auto-trade route can approve inside its own request. Both use `bot-mode-auto` and both still pass preflight. Neither runs when the server mode is LIVE.
