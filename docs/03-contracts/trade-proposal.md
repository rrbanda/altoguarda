# Trade proposal and approval contract — DRAFT

## Example *illustrative* proposal (not live advice)
```json
{
  "schema_version": "0.1",
  "proposal_id": "prop_example_001",
  "mode": "PAPER",
  "account_ref": "paper-account-example",
  "instrument_ref": "example-XYZ-US",
  "symbol": "XYZ",
  "side": "BUY",
  "quantity": "25",
  "order_type": "LIMIT",
  "limit_price": "100.00",
  "currency": "USD",
  "time_in_force": "DAY",
  "protective_exit": {"stop_price": "96.00", "target_price": "108.00", "policy": "APPROVED_ATTACHED_BRACKET"},
  "strategy_id": "UNAPPROVED_EXAMPLE",
  "strategy_version": "draft",
  "risk_decision_ref": "risk_example_001",
  "quote_observed_at": "2026-10-30T15:45:00-04:00",
  "expires_at": "2026-10-30T15:50:00-04:00",
  "proposal_hash": "SERVER_COMPUTED_HASH_REQUIRED"
}
```

## Mandatory requirements
- Schema must be validated and rejected if fields are missing, ambiguous, unsupported by broker or inconsistent with risk approval.
- Exact approval binds account, instrument ID, direction, quantity, type, prices, stop/target handling, mode, time-in-force, relevant price bounds and expiry, not just a conversational "yes".
- Approval signed by trusted identity control and consumed exactly once. Reapproval on material drift, policy version change or expiry.
- Proposal and execution state transitions must emit audit events and preserve references to evidence.
- No execution with this example: values are hypothetical; strategy and decision are explicitly UNAPPROVED.
