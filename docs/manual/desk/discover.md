# Discover

Status: **As built.** Route: `/discover`. Requirements: AR-F02, AR-F04.

Discover is the swing pipeline, not a one-shot ranked list. The web app scans a liquid universe, applies SEPA structure and quality floors, and keeps each name in a column until you promote, demote, or reject it.

| Column | You are looking at |
|--------|--------------------|
| Qualified | Valid uptrend structure worth tracking |
| On Deck | A setup forming near its pivot |
| Actionable | Near the entry, with a plan you can take into Analysis |

The internal stage for Qualified may still be stored as `WATCHLIST`. The board label is Qualified. On Deck and Actionable are the later stages.

## What you see

A market context bar with the server regime, scan progress while a scan is running, a briefing card of what changed, and a detail panel for the selected name: chart, explanation, and catalysts such as earnings. You can promote, demote, or reject. Reject asks you to confirm.

## What it will not do

The scan does not place an order. If the regime snapshot is missing, the scan returns no trade instead of assuming a moderate market. OFF also returns no trade. You move a name with promote, demote, or reject. During the cash session the web app also moves names: Qualified toward On Deck near a pivot, and On Deck toward Actionable when the classifier says the entry is ready. A proposal is created when you press Draft Plan on [Analysis](analysis.md), or when that same job drafts one for a top Actionable name that already has a recent buy brief. Neither path submits the order.

The full requirement write-up is [feature-discovery](../../00-product/feature-discovery.md). This page is the screen as it is built.
