---
name: audit-trail
description: >
  Manage the immutable event log that records every trading decision, order
  submission, fill, error, approval, reconciliation, and configuration change.
  Defines what to retain, for how long, how to query historical decisions,
  how to generate compliance exports, and how to maintain audit integrity.
  Supports post-incident investigation and regulatory requirements.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Audit, Compliance, Logging, Traceability, Swing-Trading]
    related_skills: [approve-trade, reconcile-broker, trade-journal, explain-performance]
---

# Audit Trail

**Per the architecture (bounded context #8): "Event log and audit store —
versioned events, state change evidence, retention." Per the threat model:
"immutable audit identifiers."**

**The audit trail is the forensic record. If something goes wrong — an
unexpected fill, a missing stop, a reconciliation mismatch — this is
where you reconstruct exactly what happened.**

## What Gets Logged

Every event that changes trading state, makes a trading decision, or
interacts with the broker.

### Event categories:

| Category | Events | Retention |
|----------|--------|-----------|
| Orders | Submission, fill, partial fill, rejection, cancellation, timeout, modification | `AUDIT_RETENTION_ORDERS` (CONFIG.md, minimum 7 years for tax) |
| Approvals | Request, approval, rejection, expiry, voiding, hash verification | `AUDIT_RETENTION_APPROVALS` (7 years) |
| Positions | Open, close, adjustment, corporate action, stop modification | `AUDIT_RETENTION_POSITIONS` (7 years) |
| Risk gate | Every ALLOW/BLOCK/REQUIRES_REVIEW decision with inputs | `AUDIT_RETENTION_RISK` (3 years) |
| Data quality | Every quality check result, staleness detections | `AUDIT_RETENTION_DATA` (1 year) |
| Reconciliation | Every reconciliation result with full comparison | `AUDIT_RETENTION_RECON` (3 years) |
| Configuration | Every CONFIG.md change, strategy version, parameter update | `AUDIT_RETENTION_CONFIG` (permanent) |
| Errors | Every error, recovery attempt, escalation | `AUDIT_RETENTION_ERRORS` (3 years) |
| Notifications | Every notification sent, channel, acknowledgment | `AUDIT_RETENTION_NOTIFICATIONS` (1 year) |
| Sessions | Agent start, stop, crash, recovery | `AUDIT_RETENTION_SESSIONS` (1 year) |

### Event record format:

```
audit_event:
  event_id: unique immutable identifier (UUID v4)
  timestamp: ISO 8601 with timezone
  category: ORDER | APPROVAL | POSITION | RISK | DATA | RECON |
            CONFIG | ERROR | NOTIFICATION | SESSION
  event_type: specific event (e.g., ORDER_SUBMITTED, APPROVAL_GRANTED)
  
  # Correlation
  plan_id: linked trade plan (if applicable)
  order_id: broker order ID (if applicable)
  client_order_id: idempotency key (if applicable)
  approval_id: linked approval (if applicable)
  symbol: ticker (if applicable)
  
  # Context
  account_mode: PAPER | LIVE
  strategy_version: CONFIG.md hash
  regime: market regime at event time
  
  # Event-specific data
  payload: structured data specific to the event type
  
  # Source
  source_skill: which skill generated this event
  source_action: what action triggered it
  
  # Integrity
  sequence_number: monotonically increasing per session
  previous_event_hash: hash of the prior event (chain integrity)
```

### Immutable identifiers:

- `event_id`: generated once, never changes. UUID v4.
- `sequence_number`: monotonically increasing within each session.
  Gaps indicate missed events (investigate).
- `previous_event_hash`: each event includes the hash of the prior event,
  creating a tamper-evident chain. If an event is modified or deleted,
  the chain breaks.

## Event Chain Integrity

### Hash chain:

```
Event 1: hash(event_1_data) → H1
Event 2: hash(event_2_data + H1) → H2
Event 3: hash(event_3_data + H2) → H3
```

If someone modifies Event 2 after the fact, H2 changes, which makes H3
invalid. This provides tamper evidence (not tamper prevention — this is
a trading journal, not a blockchain).

### Integrity verification:

Periodically (daily, as part of end-of-day-review):
1. Walk the event chain from the last checkpoint.
2. Verify each `previous_event_hash` matches the computed hash.
3. Verify sequence numbers are contiguous (no gaps).
4. If chain is broken: ALERT. Investigate possible data corruption.

## Querying the Audit Trail

### Common queries:

| Query | Use case |
|-------|----------|
| "Show me everything that happened with AAPL trade X" | Post-trade review, dispute investigation |
| "What orders were submitted between 10 AM and 11 AM on date Y?" | Incident reconstruction |
| "Which approvals were voided and why?" | Approval process audit |
| "How many risk gate blocks occurred this month?" | Risk policy effectiveness |
| "Show all reconciliation mismatches in Q3" | Operational health assessment |

### Query by correlation:

Using `plan_id`, you can reconstruct the complete lifecycle of a trade:
1. Plan creation (from draft-trade-plan)
2. Risk gate check (from portfolio-risk-gate)
3. Approval request and grant (from approve-trade)
4. Data quality check (from validate-data)
5. Order submission (from execute-entry)
6. Fill confirmation (from execute-entry)
7. Protective order verification (from execute-entry)
8. Daily position reviews (from manage-position)
9. Stop adjustments (from manage-position)
10. Exit submission and fill (from execute-exit)
11. Trade journal entry (from trade-journal)
12. Performance attribution (from explain-performance)

### Query by time window:

For incident investigation, pull all events within a time window
regardless of category. This shows the complete system state during
the incident.

## Retention and Cleanup

### Retention rules:

- **Tax-relevant data** (orders, fills, positions, cost basis): 7 years
  minimum. The IRS can audit up to 7 years back in some circumstances.
- **Risk and operational data**: 3 years. Useful for strategy evaluation
  and operational improvement.
- **Transient data** (data quality checks, routine notifications): 1 year.
  Useful for debugging but not long-term critical.
- **Configuration changes**: permanent. Always know what the settings
  were at any point in history.

### Cleanup procedure (annual):

1. Identify events past their retention period.
2. Export to a compressed archive before deletion.
3. Verify the archive is readable and complete.
4. Delete the expired events from active storage.
5. Log the cleanup as an audit event (meta!).

### Storage in Hermes memory:

Audit events are stored with keys:
- `audit:events:<YYYY-MM-DD>:<sequence>` — individual events
- `audit:index:<category>:<YYYY-MM>` — category indexes for fast lookup
- `audit:chain:last_hash` — current chain head for integrity
- `audit:chain:last_sequence` — current sequence number

## Compliance Export

### For tax preparation:

Generate a report of all trades for a tax year:
- Every buy and sell with dates, prices, quantities, fees.
- Cost basis calculations.
- Wash sale adjustments.
- Format compatible with Form 8949 (see `tax-tracking`).

### For operational review:

Generate a report covering:
- All risk gate decisions with reasons.
- All approval grants and rejections.
- All error events and recovery actions.
- System uptime and reliability metrics.

### Export format:

```
audit_export:
  export_date: when generated
  period: start to end date
  categories: which event categories included
  event_count: total events
  format: JSON | CSV
  integrity: chain verification result (VALID | BROKEN at event X)
  
  events: [list of audit events]
```

## Sensitive Data in Audit Trail

The audit trail contains trading data that is sensitive:
- Dollar amounts, share counts, account balances.
- Order details, fill prices, P&L.

### Storage security:

- Audit data is stored locally (not in external channels).
- Access to audit data requires the same security as account access.
- Audit exports should be treated as confidential.
- Never include audit data in notification messages.

### What is NOT stored in the audit trail:

- API keys or credentials (never, anywhere).
- Full account numbers (masked: `PA****45`).
- User passwords or authentication tokens.

## Verification

- Every state-changing event produces an audit record.
- Event IDs are unique and immutable.
- Hash chain integrity is verified daily.
- Sequence numbers are contiguous (no gaps).
- Retention policies are enforced annually.
- Tax-relevant data is retained for at least 7 years.
- Trade lifecycle can be reconstructed from plan_id correlation.
- No credentials or full account numbers in audit records.
