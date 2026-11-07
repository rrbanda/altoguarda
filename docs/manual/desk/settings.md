# Settings

Status: **As built.** Route: `/settings`. Requirement: AR-F01.

Settings shows the account the server is bound to, and the strategy numbers the server is using. It is a display.

## What you see

- Broker, account id, and mode. Mode is PAPER or LIVE, with the server-controlled flag from `GET /api/settings/mode`.
- Last reconciliation time, when the account payload includes it.
- Read-only strategy figures: max positions, heat, daily loss, max drawdown, default risk per trade, and the strategy version.
- Notification rows for trade alerts, risk warnings, system alerts, and a quiet-hours label.

## What it will not do

The mode chip does not switch the server. Strategy numbers do not save from this form. Notification switches do not persist. Changing a limit is an environment and policy change, reviewed under [the risk policy](../../01-trading/risk-policy.md), not a click on this page.
