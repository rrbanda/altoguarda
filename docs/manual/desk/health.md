# System Health

Status: **As built.** Route: `/health`. Requirement: AR-F01.

Health is the operator's view of dependencies and of the jobs the web process runs.

## What you see

Service cards for PostgreSQL, Redis, and the broker. Redis is probed so you can see that the display cache is reachable. The trading gate does not read Redis.

Freshness comes from `trading_controls`:

| Signal | Treated as stale when |
|--------|------------------------|
| Quotes | Older than 15 minutes during the US cash session, weekdays 9:30–16:00 America/New_York. Weekends are not marked stale for this rule. Holidays are not modeled |
| Positions | Older than 120 seconds |
| Orders | Older than 120 seconds |
| Reconciliation | Older than 5 minutes, or the last run was not clean |

Cron rows are the ten jobs the web process records: reconciliation, watchlist evaluation, proposal expiry, settlement, time-stop check, auto-promote, discover evaluation, risk snapshot, briefing generation, and bot auto-approve. A failed load stays an error.

## What it will not do

A green Redis card does not mean the gate is open. A green broker card does not mean a new entry is allowed. Use the gate rules in [How an entry is allowed](../how-an-entry-is-allowed.md).
