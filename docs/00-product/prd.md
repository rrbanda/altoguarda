# Altoguarda PRD v0.1 — DRAFT

## Summary
A long-only, US-listed stock and ETF swing-trading agent for an initially single user. Typical holding window: 2–20 trading days. Independent PAPER and LIVE execution modes. Every live entry and discretionary material change requires explicit human approval; previously approved protective exits may execute as authorized.

## In-scope capabilities
| ID | Capability | V1 acceptance outcome |
|---|---|---|
| AR-F01 | Market/session intelligence | Show market conditions, source timestamps, exchange session and data health |
| AR-F02 | Universe and discovery | Scan selected liquid universe reproducibly, explain filters and exclusions |
| AR-F03 | Strategy evaluation | Produce deterministic setup metrics, rule version and invalidation |
| AR-F04 | Catalyst screening | Highlight earnings and impactful scheduled events with provenance |
| AR-F05 | Opportunity ranking | Explain ranking; never fabricate win probabilities or guaranteed returns |
| AR-F06 | Trade proposal | Include exact account, symbol/instrument, side, quantity, entry, stop, target, expiry, cost/risk checks |
| AR-F07 | Risk-policy gateway | Deny or require review for violating position, concentration or account rules |
| AR-F08 | Human approval | Authenticated exact-payload approval with expiry and drift checks |
| AR-F09 | Paper broker execution | Submit/track/reconcile paper orders through broker adapter |
| AR-F10 | Live broker execution | Submit/track/reconcile explicitly approved live orders |
| AR-F11 | Position lifecycle | Manage open state, preauthorized protective orders, and proposed discretionary exits |
| AR-F12 | Reporting | Show broker-backed P&L, audit trails, costs and benchmark context |
| AR-F13 | Alerts | Deliver actionable, deduplicated notifications with clear urgency and environment |
| AR-F14 | Agent chat | Explain evidence, status and limitations; chat cannot bypass trading policies |
| AR-F15 | Historical evaluation | Point-in-time strategy tests with declared bias/coverage/cost limitations |
| AR-F16 | Demo/replay | Demonstrate complete lifecycle with clearly labeled historical or simulated output |

## Non-functional requirements
- Authorized only: secrets and submission privileges isolated from LLM tooling.
- Fail-closed: stale data, invalid session, unknown order state or mismatched account blocks new exposure.
- Reproducible: strategy inputs, model/tool versions, timestamps, prompt/decision trace and outputs retained with privacy controls.
- Accessible UX: clear mode, order details, status, pending approvals, consequences and stop instructions.
- Operable: retry-safe order lifecycle, recovery, reconciliation, incident handling, kill switch.
- Non-functional budgets (latency, uptime, data freshness, costs): must be benchmarked/approved, not invented.

## Out of scope for V1
Margin, options, short selling, leverage, crypto, forex, high-frequency/day-trading as a primary strategy, discretionary unapproved live execution, multi-tenant SaaS, investment-adviser services for other users, withdrawals/transfers.

## V1 definition of done
- All P0 features have approved acceptance scenarios and passing tests.
- Paper execution lifecycle has recorded broker-confirmed evidence; live account is then activated only via controlled owner sign-off.
- Risk and security gates have independent review with zero unresolved critical issues.
- No trade can be submitted using prompt-only approval.
- Operational guide covers outages, broker disconnects and unknown fills.

## Constraints and open choices
See `open-decisions.md`. This PRD is not signed off, and does not create execution authorization.
