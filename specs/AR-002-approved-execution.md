# AR-002 — Human-approved execution
**Status:** READY — DEC-01, DEC-03, DEC-06, DEC-07, DEC-08 approved 2026-10-31.  **PRD:** AR-F06–10.

## Story
As the account owner, I want to approve the exact proposed live order and see broker-confirmed execution so that the agent cannot put my money at risk without my consent.

## BDD acceptance
- **Given** a validated proposal and risk ALLOW, **when** the authenticated user approves exact immutable payload, **then** a single-use approval bound to account, mode, full order and expiry is issued.
- **Given** any approval missing/expired/revoked/consumed or materially changed quote/order/account, **when** live order is requested, **then** the gateway rejects it and records reason.
- **Given** approved payload and fresh broker/account preflight, **when** submit succeeds, **then** broker-provided ID/status are persisted and displayed; response does not assume fill.
- **Given** a submit timeout, **when** recovery starts, **then** state is UNKNOWN and gateway queries broker state before any retry.
- **Given** a PAPER credential/account, **when** it tries to submit into LIVE, **then** authorization fails even if the UI displays LIVE.
- **Given** a previously approved protective exit, **when** the broker triggers it, **then** the system reconciles the fill without requiring a fresh approval for that authorized child order.

## Evidence
Risk policy version, approval hash and identity proof, broker response/reference, all state transitions, negative tests and independent security review.
