# End-to-end user journeys — DRAFT

## J1 Morning planning
Session calendar/data health -> market regime -> screening -> catalyst check -> ranking -> watchlist briefing; publish *no trade* if no valid signal. Every item has observation time, source, strategy version, thesis and invalidation.

## J2 Approved entry
Signal qualifies -> deterministic risk sizing -> draft exact proposed order and protective exits -> authentication and explicit approval -> immediately revalidate account/market/price/risk -> broker order submission -> durable broker ID -> stream events -> reconcile fills/partials and actual protective coverage.

## J3 Monitoring and exit
Subscribe/refresh orders and positions -> compare market conditions and preapproved exit instructions -> broker-native stop/target handles authorized automatic protective actions -> material discretionary changes become a new proposal and approval -> reconcile final fills -> journal realized performance.

## J4 Failure/recovery
Disconnect, timeout, stale data, insufficient buying power or duplicate callback -> block new exposure -> query authoritative broker state -> mark UNKNOWN until resolved -> notify user and operator -> resume only after a valid reconciliation; never assume an unacknowledged order failed.

## J5 Paper demo
Select segregated paper session -> play realistic scan and approval -> submit paper order -> show broker paper IDs/status -> optionally replay *separately labeled* historical market for end-to-end outcomes -> show marked-to-market simulated metrics. Never imply actual profits.

## J6 Historical evaluation
Freeze time window/universe/strategy version -> point-in-time input selection -> simulate session/calendar/fees/slippage -> report performance including uncertainty and data limitations -> compare against benchmark and out-of-sample holdout.
