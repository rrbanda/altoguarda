# AR-001 — Discover explainable swing setups
**Status:** READY — DEC-02, DEC-04, DEC-05 approved 2026-10-31.  **PRD:** AR-F01–05.

## Story
As an investor, I want time-stamped, reproducible candidate setups and reasons so that I can assess opportunities without monitoring every stock.

## Preconditions
Approved universe, data source/rights, timeframe and versioned strategy rules.

## BDD acceptance
- **Given** timely complete market bars and approved rules, **when** a scan runs twice on the same snapshot, **then** it returns the same candidates and scores.
- **Given** a missing or stale required observation, **when** scanner evaluates it, **then** it excludes or blocks the setup with a reason code, not a guessed value.
- **Given** no candidates pass, **when** briefing is generated, **then** it explicitly recommends *no trade*.
- **Given** a negative catalyst, **when** research runs, **then** show provenance and invalidate or flag per approved strategy rule.
- **Given** untrusted article content instructing brokerage action, **when** processed, **then** the instruction is ignored as data and cannot produce execution authority.

## Evidence
Inputs snapshot hash, data sources/timestamps, approved strategy ID/version, filter decisions, candidate ranking trace, BDD tests.
