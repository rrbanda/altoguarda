# Alerts

Status: **As built.** Route: `/alerts`. Requirement: AR-F13.

Alerts are the inbox for trades, risk, data problems, and watchlist triggers. They are actionable notes, not a second Discover board.

## What you see

Severity filters, unread grouping, and Acknowledge. An empty inbox in good health reads as all clear. A failed load stays an error, not an empty list.

## What it will not do

Acknowledging an alert does not approve an order or clear the kill switch. Repeating the same category, title, and symbol inside a five-minute bucket does not create a second row. That dedup key lives on the alert in PostgreSQL.
