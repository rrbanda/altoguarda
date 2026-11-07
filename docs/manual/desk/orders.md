# Orders

Status: **As built.** Route: `/orders`. Requirements: AR-F09, AR-F10.

Orders are the broker-facing records after a proposal is approved: the entry and its protective stop and target, grouped as a bracket.

## What you see

Filters: All, Active, Filled, and Cancelled. A row can link across to the position once the entry has a fill. An empty book links you back to Proposals.

## What it will not do

This screen does not invent a new order. Submission happens from approval. If the broker times out, the app looks up the order it already recorded. It does not send a second copy because the first reply was late.

Cancelling a pending entry is what the kill switch does. Stop and target orders are left in place unless you explicitly ask to liquidate.
