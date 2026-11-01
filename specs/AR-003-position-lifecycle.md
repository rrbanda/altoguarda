# AR-003 — Position and protective order lifecycle
**Status:** READY — DEC-01, DEC-07 approved 2026-10-31.  **PRD:** AR-F09–12.

## Story
As an investor, I want actual holdings, partial fills and protective exit coverage accurately monitored so I understand my risk after every order event.

## BDD acceptance
- **Given** partial entry fill, **when** broker reconciles, **then** position and protective quantity reflect actual filled shares, not requested shares.
- **Given** a broker reject or cancel, **when** event arrives, **then** no phantom position is created.
- **Given** a fill without broker-confirmed protection, **when** detected, **then** mark UNPROTECTED, raise urgent incident and block new exposure.
- **Given** duplicate/out-of-order fills, **when** processed, **then** idempotent accounting matches broker totals.
- **Given** restart and locally unknown order states, **when** recovered, **then** fetch/reconcile broker orders, positions and fills before enabling new orders.
- **Given** a discretionary exit change, **when** proposed, **then** require a newly approved exact action unless already included in approved protective policy.
