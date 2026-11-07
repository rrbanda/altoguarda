# Watchlist

Status: **As built.** Route: `/watchlist`. Requirement: AR-F13.

The watchlist is the short list of names near a buy point. It is not the Discover Qualified column.

## What you see

Each row has a status:

| Status | Meaning |
|--------|---------|
| MONITORING | On the list, not yet near the buy point |
| APPROACHING | Price is getting close |
| IN_ZONE | Price is at the buy area |

Names can be added by you, or marked as added by the scan when they approach a buy point. During the session the agent can write a note for approaching and in-zone names. The distance and the status come from the web app.

## What it will not do

A row turning IN_ZONE does not create a proposal and does not send an order. Alerts raised from the watchlist show up on [Alerts](alerts.md). Dedup for those alerts is a PostgreSQL key, not a Redis timer.
