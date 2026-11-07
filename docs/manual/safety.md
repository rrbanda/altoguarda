# Safety

Status: **As built**, plus the accepted rule in [ADR-0001](../02-architecture/adrs/0001-deterministic-execution-boundary.md). The numeric policy is [the risk policy](../01-trading/risk-policy.md). This page is the operator's version.

## The order of authority

1. A missing fact closes the path. Unknown quote, unknown gate, unknown account, or a database error does not become a guess.
2. The risk policy outranks a convincing brief.
3. You approve the exact proposal. A sentence in chat is not an approval.
4. The broker is the record of fills. The app reconciles to it.
5. A stop is an order, not a guaranteed price.

## Controls you can see

| Control | Where | What it does |
|---------|-------|----------------|
| Server mode | Settings | Shows PAPER or LIVE. The environment owns the value |
| Trading gate | Entry preflight, surfaced when a proposal cannot proceed | Closed until reconciliation is clean. Closed again on a kill switch or a critical mismatch |
| Regime | Overview, Discover, Risk | OFF blocks new entries. The label is computed by the server from broker tape |
| Kill switch | Risk | Closes the gate, cancels pending entry orders, leaves stop and target orders working. Liquidating positions is a separate explicit request |
| Re-open the gate | Risk, deactivate | Allowed only after a clean reconciliation younger than five minutes |
| Audit | Audit Trail | Append-only events. Verify Chain checks the hash chain |
| Reflections | Reflections | Lessons after the trade. They do not rewrite heat, size, or the gate |

## Controls you should not expect

- The model cannot see broker secrets. Agent config turns off code execution and the terminal, and it does not pass the API key into the model environment.
- Approving twice, or approving after the price has moved beyond the drift check, does not send a second casual order. The approval is for the payload that was checked.
- A weekend does not by itself mark the quote feed stale for health. A weekday cash session does, after fifteen minutes without a quote timestamp. Exchange holidays are not modeled.
- Notification toggles on Settings are displayed. They do not save.

## Your responsibility

You decide whether an approved order is one you can afford. The desk can refuse a bad one. It cannot make a good one profitable. Paper fills can differ from live fills. This software is not a registered adviser.
