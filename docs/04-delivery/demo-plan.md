# Demo design and operator runbook — DRAFT

## The story in 7 steps
1. Show clearly tagged PAPER mode with account, data freshness and market session.
2. Ask "What opportunities are actionable?" and show verified, explainable ranked candidates.
3. Show a trade plan, disconfirming evidence, risk decision and no-trade alternative.
4. Approve an exact paper order through the genuine approval UI.
5. Show broker-issued paper order ID and eventual broker-reconciled fill/partial status.
6. Demonstrate monitoring and protective exit, then show results through an explicitly labeled historical replay if the market has not moved.
7. Show a transparent journal with paper vs replay attribution, drawdown, costs and what the agent got wrong.

## Credibility requirements
- Never pretend a replay is a live trade; avoid fabricated broker IDs or market data.
- Provide a repeatable prerecorded fallback only if live vendor data/services are unavailable, labeled as such.
- Clearly expose agent reasoning, deterministic gate and human approval, not just a chatbot answer.
- Demo's main proof is successful safe order workflow, **not** an invented profit number.
- Demo environment must have no access to live broker write credentials.
