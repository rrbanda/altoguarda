# Open decisions and sign-off register

No production coding agent should fill these gaps with private guesses.
Proposed defaults are hypotheses only until explicitly approved.

---

## DEC-01 — Primary brokerage and API

**Status:** REVISED  
**Date:** 2026-10-31  
**Revision:** Owner requires use of existing brokerage accounts (Schwab, IBKR).  
**Supersedes:** Original DEC-01 (Alpaca-only). See ADR-0004.  
**Selected:** Multi-broker adapter — IBKR (primary) + Charles Schwab (secondary)

**Rejected alternatives:**
- Alpaca Trading API v2 — clean API and paper trading, but owner has existing
  accounts at Schwab/IBKR and does not want to open a new Alpaca account.
  Alpaca's advantages (paper trading, `client_order_id`) are matched by IBKR.
- Fidelity — **no public trading API for retail accounts** (confirmed Oct 2026
  by multiple Fidelity representatives). Terms of Use prohibit third-party
  automated trading tools. Technically impossible to support.

**Selected configuration:**

| Broker | Role | Paper Trading | Bracket Orders | Idempotency | Auth |
|--------|------|--------------|----------------|-------------|------|
| IBKR (primary) | Paper + Live trading | ✅ Same API, port 7497/4002 | `cOID`/`parentId` | `cOID` (24h unique) | SSO bearer / session |
| Schwab (secondary) | Live trading only | ❌ No API paper | `TRIGGER`→`OCO` | Response-only (Location header) | OAuth 2.0 (7-day refresh) |

**Supporting evidence:**
- Owner has existing funded accounts at both IBKR and Schwab.
- IBKR provides full API paper trading on the same API surface (critical for
  ADR-0002 paper/live isolation). Paper account auto-created with $1M virtual equity.
- IBKR native `cOID` field supports idempotent order identification (up to 64 chars).
- IBKR bracket orders via `cOID`/`parentId` structure in single POST request.
- IBKR SmartRouting provides best execution vs Schwab/Alpaca PFOF models.
- IBKR supports 150+ international markets — directly enables UK expansion plan.
- Schwab Trader API - Individual supports bracket orders via `TRIGGER`→`OCO`.
- Schwab $0 commissions on US equities.
- Broker adapter contract (broker-adapter.md) was already designed to be
  broker-agnostic — multi-broker support is architecturally intended.

**Known limitations:**
- IBKR requires IB Gateway or TWS process running (operational burden).
  IB Gateway restarts daily; weekly 2FA required after server reset.
- Schwab OAuth refresh token expires every 7 days — requires weekly human
  re-authorization in a browser. Token refresh must run before Friday close.
- Schwab has NO API paper trading — all paper testing uses IBKR paper account.
- Schwab resting exit orders reserve shares but position data does NOT report
  this — must cancel resting sells before emergency liquidation.
- Schwab returns no body on order POST (201 with Location header only).
- IBKR commissions: $0.005/share ($1 min, 1% max) vs Schwab's $0.
- No existing MCP servers for IBKR or Schwab — must be built.
- Both brokers require periodic human authentication (unlike Alpaca's API keys).

**Paper trading strategy:**
All paper trading development and testing runs through IBKR paper account,
regardless of intended live broker. When ready for live, user chooses
IBKR live or Schwab live.

**Impact:** Supersedes ADR-0003. Requires new ADR-0004. All skills referencing
"Alpaca" must be updated to use the broker adapter interface. MCP server
dependencies change. CONFIG.md needs broker selection parameters.

**Approver:** Owner

---

## DEC-02 — Market data sources and entitlements

**Status:** REVISED  
**Date:** 2026-10-31  
**Revision:** Updated for multi-broker architecture (IBKR + Schwab). Alpaca
market data replaced by broker-provided data + existing MCP tools.  
**Selected:** Multi-source architecture with broker as primary, MCP tools as
supplementary:

| Source | Data type | Entitlement | Latency class |
|---|---|---|---|
| IBKR Market Data | Real-time quotes, bars, trades | Market data subscription (varies by exchange, ~$4.50/mo US bundle) | Real-time |
| IBKR Market Data | Historical daily/minute bars | Included with account | Batch |
| Schwab Market Data API | Real-time quotes, historical bars | Included with account | Real-time |
| momentum-mcp | Technical screening, indicators, backtesting (101 tools) | API key required | Near-real-time |
| Equibles MCP | Fundamentals, SEC filings, financial statements | API key required | Daily refresh |
| Finviz MCP | Stock screener, market overview | API key required | Delayed (15-20 min) |

**Rejected alternatives:**
- Alpaca SIP feed — no longer applicable (Alpaca accounts not used).
- Polygon.io — excellent data quality but $199/mo for real-time; redundant with
  broker-provided data.
- Bloomberg Terminal API — institutional-grade but $2,000+/mo, far exceeds
  single-user budget.
- Yahoo Finance — no redistribution rights, unreliable API, no SLA.

**Supporting evidence:**
- IBKR provides streaming real-time data with SmartRouting-quality quotes.
  US equity snapshot data bundled; streaming may require US Securities
  Snapshot & Futures Value Bundle (~$4.50/mo).
- Schwab Trader API includes real-time streaming quotes and historical bars
  for equities/ETFs with funded account (no additional subscription).
- momentum-mcp provides 101 tools covering technical analysis needs without
  building custom indicator libraries.
- Equibles covers fundamental data and SEC filings for catalyst screening.
- Finviz provides broad screening capabilities as a supplementary source.
- Cross-source quote validation (1% divergence threshold) defined in
  `validate-data` skill mitigates single-source risk.

**Known limitations:**
- Finviz data is delayed 15-20 minutes — never use for entry price validation
  or real-time decisions. Screening and discovery only.
- momentum-mcp and Equibles are third-party MCP servers; monitor for API
  stability and breaking changes.
- No options data source in V1 (out of scope per PRD).

**Impact:** Unblocks AR-001 discovery spec, `validate-data` skill freshness
thresholds, and `morning-briefing` data quality checks.

**Approver:** Owner

---

## DEC-03 — Account model and jurisdiction

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** Single US-domiciled individual cash brokerage account at Alpaca.
No margin. No pattern day trader (PDT) implications for swing trading (holds
> 1 day by strategy design).

**Rejected alternatives:**
- Margin account — rejected per AGENTS.md rule #8 ("No margin, short selling,
  options, autonomous live orders... unless separately approved"). Margin
  introduces forced liquidation risk, interest costs, and complexity
  disproportionate to V1 risk appetite.
- LLC/entity account — adds legal complexity with no V1 benefit for single user.
- International/cross-border account — deferred; see DEC-12.

**Selected parameters:**
- Account type: Individual taxable brokerage (cash)
- Settlement: T+1 (standard US equities since May 2024)
- Currency: USD only
- Jurisdiction: US federal + state tax reporting
- Minimum account size: $25,000 (provides sufficient position diversification
  at 0.5% risk per trade; $125 risk per position allows meaningful sizing)
- PDT rule: Not applicable — strategy holds minimum 2 days; if an intraday
  exit is forced (e.g., halt recovery), document as exception and do not
  repeat within PDT window

**Impact:** Unblocks AR-002, AR-003, risk policy parameterization, tax tracking,
and settlement-aware buying power calculations.

**Approver:** Owner

---

## DEC-04 — Trading universe and filters

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** US-listed common stocks on NYSE, NASDAQ, and NYSE Arca. ETFs
permitted for regime assessment (SPY, QQQ, IWM, RSP) but not for trade entry
in V1.

**Universe filters (CONFIG.md authoritative values):**

| Filter | Value | Rationale |
|---|---|---|
| `UNIVERSE_PRICE_MIN` | $10 | Excludes penny stocks; reduces manipulation risk |
| `UNIVERSE_PRICE_MAX` | $10,000 | Excludes BRK.A-class outliers |
| `UNIVERSE_AVG_VOLUME_MIN` | 500,000 shares | Ensures sufficient liquidity for entry/exit |
| `UNIVERSE_MARKET_CAP_MIN` | $500M | Excludes micro-caps with excess idiosyncratic risk |
| `UNIVERSE_MARKET_CAP_MAX` | None | No upper cap; mega-caps eligible |

**Excluded instruments:**
- OTC / Pink Sheets — insufficient regulatory oversight, manipulation risk
- ADRs — foreign currency exposure, different corporate action handling
- SPACs (pre-merger) — binary event risk, no technical pattern reliability
- REITs — different fundamental valuation framework
- Leveraged/inverse ETFs — decay characteristics incompatible with swing holds
- Stocks with trading halts (LULD or regulatory) — wait for halt resolution

**Impact:** Unblocks AR-001 discovery spec, `scan-market` skill universe
definition.

**Approver:** Owner

---

## DEC-05 — Strategy choice and entry/exit definitions

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** Single strategy — STRAT-001: Minervini SEPA Trend Template with
VCP (Volatility Contraction Pattern) and pullback entries.

**Strategy components:**
1. **Trend qualification**: Minervini 8-point SEPA template (price above
   rising 50-day and 200-day MA, 52-week high within 25%, 52-week low
   at least 25% above, RS rating ≥ 70)
2. **Pattern recognition**: VCP (successive contractions in price range and
   volume) and orderly pullbacks to 10/21 EMA with volume dry-up
3. **Entry trigger**: Breakout above pivot/resistance on volume ≥ 1.5×
   50-day average, or bounce off rising EMA support
4. **Stop placement**: Below the most recent swing low or the bottom of the
   VCP base — whichever gives tighter risk with valid structure
5. **Target**: 2:1 minimum reward-to-risk at entry; trail stop using swing
   lows as position moves in favor
6. **Time stop**: Setup-specific (pullback: 10 days, VCP: 15 days, breakout
   failure: 3 days)

**Rejected alternatives:**
- Mean reversion / RSI oversold — counter-trend; higher false positive rate in
  trending markets which is the intended operating regime
- Momentum factor rotation — requires portfolio-level rebalancing infrastructure
  not built in V1
- Multiple concurrent strategies — increases complexity, makes attribution
  impossible with small sample sizes; violate one-change-at-a-time principle
- ML/neural network signals — not reproducible, not auditable, violates
  strategy-spec.md requirement for deterministic evaluation

**Validation requirements (before live per DEC-15):**
- Walk-forward backtest on 5+ years of data
- Out-of-sample period ≥ 1 year
- Minimum 30 trades in out-of-sample
- Strategy must be fully deterministic given the same input bars

**Impact:** Unblocks AR-001, strategy-spec.md approval, `evaluate-setup` and
`draft-trade-plan` skill parameterization.

**Approver:** Product/quant

---

## DEC-06 — Risk caps and emergency policy

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** Conservative position sizing with regime-adaptive limits.

**Per-trade risk (CONFIG.md authoritative):**

| Regime | Per-trade risk | Max positions | Portfolio heat |
|---|---|---|---|
| RISK_ON | 0.75% equity | 12 | 20% |
| RISK_MODERATE | 0.50% equity | 8 | 12% |
| RISK_CAUTIOUS | 0.25% equity | 5 | 5% |
| RISK_OFF | 0% (no new entries) | — | Existing only |

**Position concentration:**
- Maximum 8% of equity in any single position (notional)
- Absolute hard cap: 15% of equity in any single position
- Maximum 25% of equity in any single sector (GICS Level 1)
- Correlated positions (β > 0.7 over 60 days) count as 1.5× toward heat

**Circuit breakers:**
- Daily loss limit: 2% of equity → block new entries for remainder of session
- Drawdown pause: 6% from equity high-water mark → suspend all new entries
  until owner review and explicit re-enable
- Drawdown hard stop: 10% from equity HWM → initiate managed portfolio
  closure per `emergency-procedures` skill

**Emergency policy:**
- Kill switch: cancel all open entry orders immediately; do NOT cancel
  protective stops
- Managed closure: exit positions in priority order (largest losers first)
  with broker-confirmed fills before proceeding to next
- Unprotected position: highest priority — submit standalone stop-loss within
  `UNPROTECTED_POSITION_TIMEOUT_SEC` (default: 30 seconds)
- All emergency actions require broker fill confirmation; never assume flat

**Rejected alternatives:**
- 1% per trade initial risk — too aggressive for an unproven live system with
  no execution track record; scale up per `promote-to-live` graduated exposure
- No drawdown pause — unacceptable; behavioral finance research shows
  consecutive losses impair decision quality
- Percentage-only stops without dollar awareness — a 0.75% risk on a $25K
  account is $187.50; must verify this produces ≥ `MIN_SHARES` (1) after
  rounding

**Impact:** Unblocks AR-004 risk controls spec, `portfolio-risk-gate`,
`risk-sizing`, `emergency-procedures`, risk-policy.md approval.

**Approver:** Owner/risk

---

## DEC-07 — Protected-exit behavior

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** Alpaca bracket orders as primary mechanism. Every position MUST
have a protective stop-loss order confirmed by the broker at all times.

**Implementation:**
- Entry submitted as `order_class: "bracket"` with `stop_loss.stop_price` set
  to the planned stop level.
- Bracket atomicity: Alpaca guarantees the stop-loss leg is active once the
  entry fills. If entry is rejected, no stop-loss orphan exists.
- For partial fills: Alpaca adjusts the bracket legs to match filled quantity.
- Stop-loss order type: `stop` (market) for standard exits; `stop_limit` only
  when explicitly justified (risk of non-fill in fast markets).
- Trailing stops: implemented via `replace_order` to adjust stop price upward;
  never remove and resubmit (position is unprotected during the gap).

**Fallback if bracket submission fails:**
1. Submit market entry order.
2. Immediately upon fill confirmation, submit standalone stop-loss order.
3. If standalone stop submission also fails, invoke `handle-order-error`
   unprotected position procedure (highest priority alert).
4. Block all new entries until the position is protected.

**Discretionary exits:**
- OCO cancel-and-replace workflow per `execute-exit` skill.
- Danger window (between cancelling existing stop and new exit fill) is
  documented and minimized but cannot be eliminated.

**Impact:** Unblocks AR-003 position lifecycle spec, `execute-entry`,
`manage-position`, `handle-order-error`.

**Approver:** Owner/architecture

---

## DEC-08 — Approval UX and authentication

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** CLI-first authenticated approval with SHA-256 hash binding.
Web dashboard approval as secondary channel in future milestone.

**Approval payload (22 fields, hashed):**
`symbol`, `side`, `qty`, `order_type`, `limit_price`, `stop_price`,
`take_profit_price`, `time_in_force`, `order_class`, `account_id`, `mode`,
`strategy_version`, `setup_type`, `risk_r_amount`, `risk_pct`,
`reward_risk_ratio`, `regime`, `portfolio_heat_after`, `daily_loss_after`,
`policy_version`, `proposal_id`, `timestamp`

**Authentication:**
- CLI approval: cryptographic signature using locally-stored private key
  (Ed25519). The agent never holds the signing key.
- Future web approval: session-authenticated POST with CSRF protection.
- LIVE mode approval additionally requires: verified identity (not chat text),
  IP allowlist (configurable), and explicit `mode: LIVE` confirmation.
- Chat text, natural language, or LLM output CANNOT constitute approval
  (AGENTS.md rule #2, #3).

**Expiry and invalidation:**
- Market hours: approval valid for 30 minutes
- Outside market hours: approval valid until next market open + 15 minutes
- Absolute cap: 4 hours regardless of market state
- Price drift > `DQ_ENTRY_DRIFT_MAX_PCT` (default 1.5%) from approval-time
  quote invalidates the approval automatically
- Any change to the 22 hashed fields invalidates the approval

**Approval state machine:**
`PENDING → APPROVED → USED` (terminal: order submitted)  
`PENDING → EXPIRED` (time elapsed)  
`APPROVED → VOID` (price drift, manual cancel, or field change)  
`APPROVED → EXPIRED` (time elapsed without use)

**Impact:** Unblocks AR-002 approved execution spec, `approve-trade` skill,
ADR-0001 deterministic execution boundary.

**Approver:** Owner/security

---

## DEC-09 — Hosting, operating model, identity and secrets

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** Self-hosted single-tenant deployment on a Linux VPS (initial),
with infrastructure-as-code for reproducibility.

**Architecture:**
- **Runtime**: Docker Compose on a single VPS (e.g., Hetzner, DigitalOcean,
  or AWS Lightsail — $20-40/mo for 4 vCPU / 8 GB RAM)
- **Secret management**: HashiCorp Vault (dev mode initially, production
  sealed mode before live). Secrets injected as environment variables at
  container start. Never in code, config files, or container images.
- **Database**: PostgreSQL 16 for relational data (positions, orders, config,
  audit events). Append-only audit table with hash chain integrity.
- **Cache/queue**: Redis 7 for MCP response caching, rate limit tracking,
  and inter-service pub/sub.
- **Backup**: Automated daily PostgreSQL pg_dump to encrypted off-site storage
  (S3-compatible). 30-day retention. Tested restore procedure quarterly.
- **Monitoring**: Prometheus + Grafana for system metrics; structured JSON
  logging to stdout; log aggregation via Loki or similar.
- **Network egress**: Allowlisted to IBKR API endpoints (`api.ibkr.com`,
  `localhost:5000` for Client Portal Gateway), Schwab API endpoints
  (`api.schwabapi.com`), MCP server endpoints, LLM provider endpoints,
  and notification channels only. All other outbound traffic blocked.

**Identity and access:**
- Single operator (owner). No multi-user auth in V1.
- SSH key-only access to VPS. No password authentication.
- Vault access via token with TTL. Separate tokens for paper and live
  credential namespaces.
- Container processes run as non-root with read-only filesystem where possible.

**Rejected alternatives:**
- Kubernetes — operational overhead disproportionate for single-tenant V1
- Serverless (Lambda/Cloud Run) — cold start latency incompatible with
  time-sensitive order operations; WebSocket connections for market data
  require persistent processes
- Local-only (laptop) — unacceptable reliability; laptop sleep/shutdown
  leaves positions unmonitored
- Managed PaaS (Heroku/Railway) — less control over network egress, secret
  isolation, and process lifecycle

**Impact:** Unblocks stack-and-environments.md, deployment pipeline, secret
management architecture.

**Approver:** Owner/architecture

---

## DEC-10 — Technology stack

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:**

| Layer | Technology | Version | Rationale |
|---|---|---|---|
| Language | Python | 3.12+ | Best ecosystem for financial data, LLM integration, and MCP tooling |
| Agent framework | Hermes | Latest | MCP-native, persistent memory, cron blueprints, multi-platform delivery |
| HTTP framework | FastAPI | 0.110+ | Async, typed, OpenAPI docs, WebSocket support |
| Database | PostgreSQL | 16+ | ACID transactions, JSONB for flexible event payloads, proven reliability |
| Cache | Redis | 7+ | Sub-millisecond lookups, pub/sub, rate limiting |
| Task scheduling | APScheduler + Hermes cron | — | Blueprints for recurring skills; APScheduler for system-level jobs |
| Testing | pytest + hypothesis | — | Property-based testing for risk calculations |
| Type checking | mypy (strict) | — | Financial code requires type safety |
| Linting | ruff | — | Fast, comprehensive Python linting |
| Containerization | Docker + Compose | — | Reproducible deployment |
| CI/CD | GitHub Actions | — | PR gates, test matrix, secret scanning |

**Rejected alternatives:**
- TypeScript/Node.js — weaker numerical/financial library ecosystem (no
  pandas/numpy equivalent with same maturity); async model adds complexity
  for sequential trading logic
- Rust — excellent performance but development velocity too slow for V1;
  swing trading has no latency requirements justifying systems language
- Go — limited financial library ecosystem; no significant advantage over
  Python for this workload
- LangChain/LangGraph — considered for orchestration but Hermes provides
  tighter MCP integration with persistent memory and cron scheduling
  built in; LangGraph remains a candidate for complex multi-agent workflows
  if needed later

**Impact:** Unblocks all M1 implementation, CI/CD pipeline setup, developer
environment configuration.

**Approver:** Owner/architecture

---

## DEC-11 — Historical data cost, budget and retention

**Status:** APPROVED  
**Date:** 2026-10-31  
**Status:** REVISED  
**Revision:** Updated for IBKR + Schwab broker architecture (Alpaca retained for paper).

**Selected:** Minimize external data costs by leveraging broker-included
market data and free-tier MCP tools.

**Budget:**

| Item | Monthly cost | Notes |
|---|---|---|
| IBKR US Securities Snapshot Bundle | ~$4.50 | Streaming US equity data (may be waived with $30/mo commissions) |
| IBKR account minimums | $0 | No maintenance fee for accounts > $100K or age < 26; otherwise $10/mo (waivable with $10 commissions) |
| IBKR commissions | Variable | $0.005/share ($1 min, 1% max). ~$2-5/trade for typical positions |
| Schwab commissions | $0 | Zero commission US equities |
| VPS hosting | $20-40 | Per DEC-09 |
| LLM API (Claude/GPT) | $50-100 | Research, catalyst analysis, explanations |
| MCP tool APIs | $0-50 | Depends on tier; free tiers sufficient for V1 volume |
| **Total** | **$75-200/mo** | Lower than Alpaca model (no $99/mo SIP fee) |

**Historical data:**
- IBKR provides historical daily and intraday bars included with account.
- Schwab Trader API provides historical bars for equities/ETFs included.
- momentum-mcp provides backtesting and screening tools.
- Data stored locally in PostgreSQL for backtesting and replay.
- Retention: 7 years for trade records (tax compliance); 3 years for
  market data bars; 1 year for intraday tick data.
- No redistribution — data used solely for personal trading analysis.

**Rejected alternatives:**
- Alpaca Algo Trader Plus ($99/mo) — no longer applicable (Alpaca retained for paper)
- Polygon.io ($199/mo) — expensive; broker data sufficient for swing trading
- Quandl/Nasdaq Data Link — primarily fundamental/alternative data; Equibles
  MCP covers fundamental needs

**Impact:** Unblocks market-data-policy.md data source declarations,
`backtest-strategy` historical data availability.

**Approver:** Owner

---

## DEC-12 — Taxes, regulatory, and account restrictions

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** US individual taxpayer, standard brokerage tax reporting.

**Tax treatment:**
- All trades reported on IRS Form 8949 / Schedule D
- Cost basis method: Specific identification (allows tax-lot optimization);
  FIFO as fallback
- Short-term capital gains (held < 1 year): taxed as ordinary income
- Long-term capital gains (held ≥ 1 year): reduced rate (unlikely for swing
  trading but tracked)
- Wash sale rule: 30-day lookback and lookahead; disallowed loss added to
  replacement position cost basis; tracked by `tax-tracking` skill
- Estimated quarterly tax payments: owner responsibility; system provides
  YTD realized gain/loss report to assist

**Regulatory:**
- Not a registered investment adviser (RIA). System is for personal use only.
- No solicitation, no managing others' money, no performance advertising.
- Alpaca is SEC/FINRA regulated; SIPC protection up to $500K.
- Pattern Day Trader rule: monitored but not expected to trigger (swing holds
  ≥ 2 days by strategy design). If an intraday round-trip occurs (emergency
  exit), log it and verify PDT count stays below 3 in rolling 5 business days.

**Account restrictions:**
- No margin (DEC-03)
- No options, futures, forex, crypto (PRD out-of-scope)
- No withdrawals/transfers via API — manual only through Alpaca dashboard
- Broker API scoped to trading + data; no ACH/wire permissions

**Impact:** Unblocks `tax-tracking` skill parameterization, quarterly
reporting, `trade-journal` cost basis tracking.

**Approver:** Owner/legal/tax

---

## DEC-13 — Notification channels and delivery

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** Tiered notification delivery with CLI primary, Telegram
secondary, email for summaries.

**Channel configuration:**

| Channel | Use case | Latency target | Data masking |
|---|---|---|---|
| CLI (terminal) | Primary real-time alerts during active sessions | < 1 second | Full detail permitted (local) |
| Telegram Bot | Mobile alerts when away from terminal | < 30 seconds | Percentages and R-multiples only; no dollar amounts, account numbers, or share counts |
| Email (SMTP) | Daily/weekly summary reports | < 5 minutes | Summary statistics only; no position details |

**Category routing:**

| Category | CLI | Telegram | Email |
|---|---|---|---|
| URGENT (unprotected position, credential failure, reconciliation drift) | ✅ Immediate | ✅ Bypass quiet hours | ❌ Too slow |
| IMPORTANT (approval request, fill, rejection) | ✅ Immediate | ✅ Respect quiet hours | ❌ |
| ROUTINE (briefing, journal, review) | ✅ Queued | ❌ | ✅ Batched |

**Quiet hours:** 21:00–07:00 local time. URGENT bypasses. Configurable.

**Escalation chain:** If URGENT alert is not acknowledged within 5 minutes
on CLI, escalate to Telegram. If not acknowledged within 15 minutes on
Telegram, send email.

**Rejected alternatives:**
- SMS — cost per message, carrier reliability issues, no rich formatting
- Discord — adds another platform dependency; Telegram bot API is simpler
  and more reliable for 1:1 notifications
- Push notifications (mobile app) — requires native app development, out of
  scope for V1

**Impact:** Unblocks `configure-notifications` skill, notification delivery
implementation, `emergency-procedures` escalation.

**Approver:** Owner

---

## DEC-14 — Data use for LLM model vendors

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** Minimize sensitive data exposure to LLM providers with explicit
opt-out of training data retention.

**Data handling rules:**
- **Never send to LLM**: Account numbers, API keys/secrets, exact dollar
  balances, exact share quantities, broker session tokens, personal
  identifying information
- **Permitted in LLM context**: Stock symbols, price levels, percentage
  changes, R-multiples, technical indicator values, news text (public),
  SEC filings (public), strategy parameters (non-proprietary)
- **Sanitization**: All prompts pass through a redaction layer that strips
  patterns matching account IDs, API keys, dollar amounts > threshold,
  and PII before submission to LLM API

**Vendor requirements:**
- Use API plans with explicit data retention opt-out (Anthropic API, OpenAI
  API with data retention disabled, or self-hosted models)
- No consumer-tier products (ChatGPT Plus, Claude.ai consumer) for trading
  analysis — these may retain conversation data for training
- Review vendor terms of service and data processing agreements annually

**LLM provider selection:**
- Primary: Anthropic Claude API (enterprise data handling, no training on
  API inputs by default)
- Secondary: OpenAI API with organization-level data retention opt-out
- Self-hosted fallback: Evaluate for regime assessment and screening if
  API costs exceed budget

**Impact:** Unblocks threat-model.md data flow controls, `agent-conversation`
skill privacy guardrails.

**Approver:** Owner/security

---

## DEC-15 — Performance benchmark and go-live threshold

**Status:** APPROVED  
**Date:** 2026-10-31  
**Selected:** Predeclared quantitative thresholds that must ALL be met before
live trading activation.

**Benchmark:** SPY total return (dividends reinvested) over the same calendar
period. All performance reported both absolute and relative to benchmark.

**Backtest validation gates (STRAT-001):**

| Metric | Minimum threshold | Rationale |
|---|---|---|
| Sample size | ≥ 100 trades (in-sample) + ≥ 30 trades (out-of-sample) | Statistical significance |
| Expectancy (R) | > 0.15R | Must be meaningfully positive after costs |
| Win rate | > 35% | Consistent with 2:1+ R:R strategy |
| Profit factor | > 1.3 | Gross profit / gross loss |
| Max drawdown | < 20% of equity | Capital preservation |
| Sharpe ratio | > 0.5 (annualized) | Risk-adjusted return above noise |
| Walk-forward efficiency | > 50% | Out-of-sample captures ≥ 50% of in-sample performance |

**Paper trading gates (before live):**

| Metric | Minimum threshold |
|---|---|
| Paper trades completed | ≥ 50 |
| Paper trading duration | ≥ 60 calendar days |
| Paper expectancy | > 0R (positive after simulated costs) |
| Execution accuracy | > 95% (orders filled within expected parameters) |
| System uptime | > 99% during market hours over paper period |
| Reconciliation accuracy | Zero unresolved mismatches at paper end |
| All emergency procedures | Tested at least once in paper |

**Go-live process:** Per `promote-to-live` skill — graduated exposure over
~6 weeks (0.25% risk → 0.50% → 0.75% → normal), with rollback criteria at
each phase.

**Ongoing live monitoring:**
- Monthly strategy degradation check per `monthly-review` skill
- If live Sharpe drops below 0.3 over rolling 3 months, trigger
  `quarterly-strategy-review` early
- If live max drawdown exceeds 10%, invoke `emergency-procedures` drawdown
  hard stop

**Rejected alternatives:**
- No predeclared thresholds ("just see how it goes") — behavioral bias toward
  continuing a losing strategy; predeclared gates enforce discipline
- Profitability-only threshold — ignores risk-adjusted return; a strategy can
  be profitable with unacceptable drawdowns
- Short paper period (< 30 days) — insufficient to observe strategy behavior
  across different market conditions

**Impact:** Unblocks performance-and-validation.md approval, `promote-to-live`
gate checklist, `backtest-strategy` go/no-go criteria.

**Approver:** Owner/quant

---

## Recording a decision

Each resolved item requires date, selected option, rejected alternatives,
supporting evidence, impact, approving owner and any impacted ADR/spec/test.
Move status OPEN → APPROVED; update dependent documentation. Deciding the
broker alone does not authorize live orders.
