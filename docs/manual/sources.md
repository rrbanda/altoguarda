# Sources for this manual

Status: **As built.** If a sentence in the manual and a file in this table disagree, fix the manual or fix the code in the same change. Do not leave both.

| Claim | Source |
|-------|--------|
| Sidebar routes | `web/src/components/shell/Sidebar.tsx` |
| `/approvals` and `/journal` redirects | `web/src/app/(dashboard)/approvals/page.tsx`, `journal/page.tsx` |
| Overview is the command center | `web/src/app/(dashboard)/page.tsx`, `web/src/components/overview/CommandCenter.tsx` |
| Discover columns | `web/src/components/discovery/PipelineRail.tsx` |
| Qualified stored as `WATCHLIST` | `web/src/components/discovery/CandidateCard.tsx` |
| Analysis phases and Draft Plan | `web/src/components/analysis/phases.ts`, `BriefActions.tsx`, `web/src/lib/analysis/draft-plan-gate.ts` |
| Proposal tabs and Approve | `web/src/app/(dashboard)/proposals/page.tsx` |
| Order filters | `web/src/app/(dashboard)/orders/page.tsx` |
| Position stop-to-target bar | `web/src/app/(dashboard)/positions/page.tsx` |
| Kill switch cancels entry orders only | `web/src/app/api/settings/kill-switch/route.ts` |
| Settings mode is server-controlled and toggles do not save | `web/src/app/(dashboard)/settings/page.tsx` |
| Briefing type labels | `web/src/app/(dashboard)/briefings/page.tsx` |
| Paper cron clocks | `deploy/openshift/paper/config.yaml` |
| Agent capability and which jobs are scheduled | `deploy/openshift/base/startup.yaml.tpl` |
| Live agent never schedules auto-trade | `startup.yaml.tpl` instance check |
| Auto-trade route is paper-only | `web/src/app/api/discover/auto-trade/route.ts` |
| Entry preflight ages and OFF regime | `web/src/lib/trading/decision-rules.ts`, `web/src/lib/services/entry-preflight.ts` |
| Gate, peak, regime, freshness in PostgreSQL | `web/src/db/schema.ts` `tradingControls`, `web/src/lib/services/trading-controls.ts` |
| Redis is the quote cache, 5s and 3s | `web/src/lib/redis.ts`, `web/src/lib/services/quote-service.ts` |
| Alert dedup key | `web/src/lib/services/alert-service.ts`, `alerts.dedupKey` |
| Heartbeat names and freshness windows | `web/src/lib/services/health-service.ts` |
| Broker selection and Alpaca paper-URL guard | `web/src/lib/broker/index.ts`, `alpaca-adapter.ts` |
| Immediate reconciliation on boot | `web/src/lib/services/background-jobs.ts` |
| Auto-promote and auto-draft of up to three proposals | `web/src/lib/services/discover-auto-promote.ts`, `background-jobs.ts` |
| In-process auto-approve only for `discover_auto_propose` | `runBotAutoApprove` in `background-jobs.ts` |
| Briefing fallback when the cron note is missing | `generateBriefing` in `background-jobs.ts` |
| Local dev port 3456 and passphrase default | `web/package.json`, `.env.example`, `web/src/lib/auth.ts` |
| No Schwab adapter | `web/src/lib/broker/` contains Alpaca and IBKR only |
| No replay or backtest page | No `replay` route under `web/src/app` |

Accepted decisions that this manual does not rewrite:

- [ADR-0001](../02-architecture/adrs/0001-deterministic-execution-boundary.md) — the model does not submit live orders.
- [ADR-0002](../02-architecture/adrs/0002-paper-live-isolation.md) — paper and live credentials stay apart.
- [ADR-0004](../02-architecture/adrs/0004-multi-broker-architecture.md) — Alpaca for paper, IBKR and Schwab named for live. Schwab is not built. The manual says so and leaves the ADR text alone.
