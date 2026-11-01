# Canonical domain model v0.1 — DRAFT

All identifiers and times are explicit, typed and serializable. Trading prices and quantities must use decimal-safe arithmetic, not binary float, in authoritative calculations.

## Entities
- `Instrument`: canonical broker instrument ID, exchange, symbol, currency, type, tradability status, corporate-action mapping.
- `MarketObservation`: source, exchange, observed/received timestamps, delay entitlement, quote/trade/bar fields and quality.
- `Signal`: strategy ID/version, instrument, timeframe, timestamp, evidence references, condition results, expiry.
- `TradeProposal`: proposal ID/version, account/environment, immutable order details, stop/target, estimated costs, risk assessment, signal links, expiry.
- `RiskDecision`: proposal hash, policy version, input snapshot hash, result ALLOW/BLOCK/REVIEW and reason codes.
- `Approval`: authenticated approver, proposal hash, environment/account, expiry, one-time use/revocation, scope.
- `ExecutionIntent`: approved immutable order, idempotency key, durable lifecycle, broker correlation IDs.
- `BrokerOrder`: broker IDs/status, requested/filled quantity, average price, fees, timestamps and relationships.
- `Position`: broker-reconciled quantity, cost basis, market value, protective coverage and last sync.
- `TradeJournal`: thesis, actions, outcome, attribution, broker references and evidence.
- `AuditEvent`: event ID/type, actor, trace ID, version, timestamp, evidence hash and prior correlation.

## Design invariants
No live order without matching valid `Approval` and `RiskDecision`; no mutable proposal after approval; one-time approval cannot be reused; `UNKNOWN` cannot be treated as `REJECTED`; reconciliation wins over optimistic model state; protect against cross-account and cross-mode IDs.
