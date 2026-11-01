# Event and lifecycle contracts — DRAFT

## Event envelope
`event_id`, `event_type`, `schema_version`, `occurred_at`, `received_at`, `actor`, `trace_id`, `correlation_id`, `environment`, `account_ref`, `source`, `payload`, optional `causation_id`.

## Required event types
`market_data_degraded`, `signal_detected`, `signal_invalidated`, `trade_proposed`, `risk_blocked`, `approval_requested`, `approval_granted`, `approval_expired`, `execution_preflight_passed`, `execution_preflight_failed`, `order_submission_started`, `order_submitted`, `order_state_unknown`, `broker_order_updated`, `fill_reconciled`, `protective_exit_unconfirmed`, `position_reconciled`, `risk_limit_hit`, `kill_switch_activated`, `trade_closed`.

## Guarantees
At-least-once event delivery should be assumed. Consumers use durable event IDs for deduplication. Order submission **must not** be retried as a generic queue replay; recover broker order state first. Emit audit-quality transitions, avoid logging secrets, preserve original broker event payload references securely.
