# Open Positions

Status: **As built.** Route: `/positions`. Requirement: AR-F11.

Positions are the open book: what the broker says you hold, joined to the plan's stop and target when the app is tracking that trade.

## What you see

P&L for each open name, and a bar from stop to target with the current price and the entry marked on it. An empty book says there are no open positions.

## What it will not do

The screen does not assume a stop will fill at the stop price. If the app and the broker disagree, reconciliation is the authority, and a critical mismatch closes the trading gate. Closing a position outside the original bracket is a discretionary exit and needs an approval path. It is not a chat command.
