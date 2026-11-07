---
name: be-proposals
description: >
  Change proposal create, approve, reject, and expiry. Use for proposal-service
  and the proposals API. Requirements AR-F06 and AR-F08. Approval hashes the
  payload, checks drift, then calls order submission.
---

# Proposals

`web/src/lib/services/proposal-service.ts`. Routes: `web/src/app/api/proposals/route.ts`, `[id]/route.ts`, `[id]/approve/route.ts`, `[id]/reject/route.ts`.

## Create

`createProposal` loads balances, positions, regime, and config, then `evaluateRiskGate`. That function blocks on heat after the trade, max positions, and existing exposure to the same symbol. It does not run the 12-check list in the draft feature spec. Status becomes `PENDING` on ALLOW and `BLOCKED` otherwise. TTL is `APPROVAL_EXPIRY_MINUTES`, default 30, stored on the proposal.

`createProposal` does not call `isTradingAllowed`. Do not claim the Redis gate runs here until you add that call.

## Approve

`approveProposal` requires status `PENDING` and an unexpired proposal. Drift uses the broker quote against entry. Threshold is `APPROVAL_ENTRY_DRIFT_MAX_PCT`, default `0.02`, converted to percent in code. Failure returns an error and does not submit.

`computeApprovalHash` is SHA-256 of proposal id, symbol, side, entry, stop, target, and quantity. It does not include account or mode. AR-002 asks for account and mode. Do not quietly change the hash without a migration plan for existing rows.

Then `submitBracketWithWal` runs. The approval row is marked consumed. The proposal becomes `EXECUTED` after that call returns success. A thrown submit must not leave the approval consumed and the proposal executed if the broker did not accept it. Read the catch path before editing it.

Bot auto-approve is `be-auth`. Humans approve with a session. The service does not check an Ed25519 signature.

## Expiry

`expireStaleProposals` runs from `be-jobs`. Reject is the reject route. Delete is allowed only for statuses the UI's `canDelete` already permits. Keep those lists aligned.
