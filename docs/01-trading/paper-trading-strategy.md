# Paper Trading Strategy — What It Proves, What It Can't, and How to Use It

**Status:** APPROVED (2026-10-31, amended 2026-11-01)  
**Depends on:** DEC-01 (Alpaca / IBKR / Schwab), DEC-05 (STRAT-001), DEC-15 (go-live gates)

---

## The honest answer upfront

Paper trading is **operationally essential** but **financially uninformative**.
It proves your system works. It does not prove your strategy makes money.

These are different questions, and confusing them is the most common mistake
in algorithmic trading development.

---

## Part 1 — How Paper Trading Works

### V1: Alpaca Paper Trading (Default)

The V1 implementation uses **Alpaca's paper trading API** at
`paper-api.alpaca.markets`. See [ADR-0004](../02-architecture/adrs/0004-multi-broker-architecture.md).

Alpaca paper uses the **same API surface** as live trading at a different
URL. No local gateway required. When you submit an order:

1. The order is NOT routed to any exchange.
2. Fills are simulated from IEX data (free tier) or SIP (paid).
3. Limit orders fill when marketable against top-of-book quotes.
4. Bracket orders work natively via `order_class: "bracket"` with
   `take_profit` and `stop_loss` child legs.
5. `client_order_id` provides idempotent order tracking.
6. Commission-free (same as live Alpaca).

**Safety guard:** The `AlpacaAdapter` derives mode from the URL and
rejects live URLs when `TRADING_MODE=PAPER`.

### Alternative: IBKR Paper Trading

IBKR paper uses the same API surface as live, on a different port
(TWS: 7497, IB Gateway: 4002). Bracket orders use `cOID`/`parentId`.
Requires IB Gateway running locally. Use when testing IBKR-specific
behavior before promoting to IBKR live.

### What the simulator does NOT model

| Real-world factor | Paper behavior | Impact on results |
|---|---|---|
| **Market impact** | Zero. A 10,000-share order fills at the same price as 1 share. | Paper results are **optimistic** for larger positions |
| **Queue position** | Limit orders fill instantly when marketable. No queue. | Paper **overfills** limit orders — live, you'd be behind thousands of other orders at the same price |
| **Liquidity check** | Order quantity is NOT checked against NBBO size. | A $500K order in a $2M daily volume stock fills perfectly in paper; live, it'd move the price 2-3% |
| **Slippage** | None beyond bid-ask spread. | Paper results are **optimistic** by roughly 0.05-0.20% per trade |
| **Partial fills** | Random 10% of eligible orders get partial fills. | **More** partial fills than live (intentional — tests your partial fill handling) |
| **Fees** | No regulatory fees (SEC, TAF, FINRA). | Negligible for swing trading (~$0.01-0.05/trade) |
| **Dividends** | Not simulated. Paper positions don't receive dividends. | Minor for short swing holds, but cost basis tracking is untested |
| **Price improvement** | None. Always fills at NBBO. | Live fills are sometimes **better** than paper (price improvement from wholesalers) |

### What this means in practice

For Altoguarda's swing trading (2-20 day holds, liquid stocks > $10, reasonable
position sizes under $20K):

- **Paper fill prices are reasonably close to live fills.** The bid-ask spread
  on liquid names is $0.01-0.05. Market impact on small positions is negligible.
- **The P&L difference will be small but real.** Expect live results to
  underperform paper by 0.1-0.3% per trade due to slippage and fees. Over 100
  trades, that's 10-30 basis points of cumulative drag.
- **Limit order fills will be more generous in paper.** If the strategy relies
  on precise limit entries at support levels, paper will fill orders that would
  sit unfilled in live markets.

---

## Part 2 — Bot Mode: Can It Run Fully Automated?

### Yes, but with a critical distinction

Paper trading CAN run in fully automated "bot mode" — the agent scans, 
evaluates, sizes, plans, and submits orders to the paper broker without
human intervention. This is the primary use case for operational validation.

### Two operating modes during paper phase

| Mode | Approval | Purpose | When to use |
|---|---|---|---|
| **Supervised bot** | Agent proposes, human approves each trade via CLI | Tests the full pipeline including approval UX | First 2-4 weeks of paper |
| **Autonomous bot** | Agent auto-approves paper trades (approval simulated) | Generates volume for statistical validation | After supervised mode proves the pipeline works |

### How autonomous paper mode works

```
paper_bot_config:
  mode: PAPER
  approval: AUTO  # Only permitted in PAPER mode
  
  # Auto-approval rules (PAPER ONLY):
  #   - All risk gates must still pass (portfolio-risk-gate is NOT bypassed)
  #   - All data quality checks must still pass (validate-data is NOT bypassed)
  #   - Regime gates still apply (RISK_OFF = no entries)
  #   - Position limits still enforced
  #   - Only the human approval step is simulated
  
  # Safety: autonomous paper CANNOT:
  #   - Access live credentials
  #   - Switch to LIVE mode
  #   - Bypass risk gates
  #   - Override portfolio limits
```

### What bot mode exercises

The agent runs the **complete daily cycle** autonomously:

| Time (ET) | Automated action | What it tests |
|---|---|---|
| 07:00 | Morning briefing | Data freshness, MCP connectivity, regime assessment |
| 09:15 | Pre-market scan | Universe filtering, screening logic, candidate ranking |
| 09:30-10:30 | Entry evaluation window | Setup detection, risk sizing, order construction |
| 09:30-16:00 | Position management | Stop trailing, bracket order monitoring, partial fills |
| 12:00, 14:00 | Periodic reconciliation | Broker state consistency, drift detection |
| 16:15 | End-of-day review | Reconciliation, P&L logging, carryover notes |
| 16:30 | Watchlist update | Alert threshold evaluation, next-day prep |

### Hermes cron blueprints drive the cycle

The skills already have production cron schedules. In paper bot mode, every
blueprint fires against the paper broker — the full operational skeleton runs
for weeks or months building real operational evidence.

---

## Part 3 — What Paper Data Is Actually Good For

### Tier 1: Operationally Definitive (paper data IS proof)

These tests produce results that are **identical** in paper and live. Paper
evidence is real evidence.

| What you're testing | Why paper is definitive | Measurement |
|---|---|---|
| **Order construction** | The API call is identical. If a bracket order submits correctly in paper, it will submit correctly live. | 100% of orders accepted without rejection |
| **Reconciliation logic** | Position/order/cash comparison logic works identically. | Zero unresolved mismatches over 60 days |
| **Error recovery** | Timeout handling, partial fill processing, unprotected position detection. | All error scenarios handled without manual intervention |
| **Risk gate enforcement** | Deterministic checks (heat, concentration, daily loss) compute the same regardless of paper/live. | Risk gates correctly BLOCK when limits breached |
| **Cron schedule reliability** | Hermes blueprints fire on schedule. | 99%+ uptime during market hours |
| **MCP server stability** | Data sources respond consistently over weeks. | < 1% timeout rate per server |
| **State machine correctness** | Order states transition correctly (PENDING → FILLED → position created → stop active). | Zero orphaned states over 60 days |
| **Credential/environment isolation** | Paper keys cannot reach live. | Verified once, but critically important |
| **Kill switch** | Cancel entries, preserve stops, managed closure. | Works within UNPROTECTED_POSITION_TIMEOUT_SEC |
| **Reconnection/restart** | Agent recovers after process restart, reconciles, resumes. | Zero lost positions after restart |

### Tier 2: Operationally Useful, Financially Approximate (paper data is indicative)

These tests produce directionally correct data, but the exact numbers will
differ in live trading. Use with declared caveats.

| What you're testing | What paper shows | What it misses | How to adjust |
|---|---|---|---|
| **Win rate** | Which setups produce winners vs losers | Queue position on limit entries may inflate win rate by 2-5% | Track limit-entry-only trades separately; add 0.1-0.3% slippage penalty |
| **R-multiple distribution** | Shape of returns (are winners bigger than losers?) | Precise entry/exit prices differ slightly | Apply ±0.15% noise to fill prices for conservative estimate |
| **Holding period** | How long trades take to resolve | Identical — time is time | No adjustment needed |
| **Regime correlation** | Strategy performance across market environments | Identical — same market, same signals | No adjustment needed |
| **Drawdown profile** | Shape and depth of equity dips | Slightly optimistic (fills are too good) | Add 10-15% to max drawdown estimate |
| **Trade frequency** | How many trades per week/month | Limit fills may inflate count | Separate market vs limit entry counts |
| **Strategy adherence** | Does the bot follow its own rules? | Identical | No adjustment needed |

### Tier 3: Financially Unreliable (paper data should NOT be trusted)

These metrics from paper trading should not be used for live trading decisions.

| What it claims | Why it's misleading | What to do instead |
|---|---|---|
| **Exact return percentage** | Cumulative small fill differences compound. 0.2%/trade over 100 trades = 20% cumulative. | Use R-multiples and expectancy instead of dollar returns |
| **Sharpe ratio (precise)** | Depends on exact returns that are approximated | Use as directional (> 0.5 is promising) not exact |
| **Limit order fill rate** | Paper fills 100% of marketable limits; live fills 60-80% | Track separately; assume 70% fill rate for live estimates |
| **Execution speed** | Paper fills in milliseconds with no queue; live may take seconds | Not relevant for swing trading (not HFT) |
| **Live profitability** | Paper cannot prove a strategy will make money with real capital | Paper is a necessary but not sufficient condition |

---

## Part 4 — The Testing Matrix

### What to test, and where each test type fits

```
                    ┌─────────────────────────────────────────────────┐
                    │           EVIDENCE LADDER                       │
                    │                                                 │
                    │   Unit tests     → Logic correct?               │
                    │        ↓                                        │
                    │   Integration    → Components connect?          │
                    │        ↓                                        │
                    │   Backtest       → Strategy has edge?           │
                    │        ↓                                        │
                    │   Demo/Replay    → Pipeline end-to-end?         │
                    │        ↓                                        │
                    │   Paper (supervised) → Real market, human loop? │
                    │        ↓                                        │
                    │   Paper (bot)    → Sustained autonomous ops?    │
                    │        ↓                                        │
                    │   Live (test)    → Real fills, small size?      │
                    │        ↓                                        │
                    │   Live (scaled)  → Production operation         │
                    └─────────────────────────────────────────────────┘
```

### Specific test scenarios and where they belong

#### A. System integration tests (paper broker, automated)

These run as part of CI or on-demand. They use the paper broker as a real
API endpoint.

| Test | Method | Pass criteria |
|---|---|---|
| Submit bracket order, verify legs | Submit order → poll until filled → check child orders exist | 3 orders (entry + stop + take-profit) in correct state |
| Cancel entry, verify no orphans | Submit order → cancel before fill → check no phantom positions | Position count = 0, order status = cancelled |
| Partial fill handling | Submit order → wait for partial fill (10% chance) → verify quantity tracking | Partial qty logged, remaining qty tracked |
| GTC expiration awareness | Submit GTC order → verify expiry tracking logic | System warns before 90-day expiry |
| Account reconciliation | Get positions → compare against local state | CLEAN reconciliation report |
| Buying power check | Check buying power → submit order exceeding it → verify rejection | Order rejected, no phantom position |

#### B. Operational soak tests (paper bot mode, multi-week)

These run the full autonomous bot for an extended period to surface
intermittent failures.

| Test | Duration | Pass criteria |
|---|---|---|
| **Full cycle reliability** | 30+ trading days | No unhandled errors, no manual intervention needed |
| **Cron schedule adherence** | 30+ trading days | All Hermes blueprints fire within 5 min of schedule |
| **MCP server resilience** | 30+ trading days | Graceful degradation when a server is slow/down |
| **Weekend/holiday handling** | Must span ≥ 1 3-day weekend | No trades attempted on closed market days |
| **Position lifecycle completeness** | 20+ round-trip trades | Every trade has entry, protective orders, exit, journal entry |
| **Reconciliation streak** | 30+ consecutive days | Zero MISMATCH_CRITICAL in 30 consecutive reconciliations |
| **Memory/resource stability** | 30+ trading days | No memory leaks, no disk growth beyond expected logging |
| **Error injection** | During soak test | Kill process mid-cycle → restart → verify recovery |

#### C. Strategy validation tests (paper bot mode, statistical)

These use paper trading volume to evaluate strategy behavior with
real-time market data. Results are approximate, not definitive.

| Metric | Minimum paper sample | What it tells you |
|---|---|---|
| **Expectancy** | 50+ trades | Is the strategy consistently positive? (Directionally reliable) |
| **Win rate by setup type** | 15+ trades per type | Which setups work? Which don't? (Reliable for relative ranking) |
| **Regime performance** | Trades across ≥ 2 regime types | Does the strategy fail in certain markets? (Reliable) |
| **Drawdown events** | ≥ 3 drawdown episodes | How does the system respond to losing streaks? (Reliable for behavior, approximate for magnitude) |
| **Time to recovery** | ≥ 2 recovery periods | How long do drawdowns last? (Reliable) |
| **Strategy adherence** | 50+ decisions | Does the bot follow its own rules under pressure? (Definitive) |

---

## Part 5 — The Paper Trading Plan

### Phase 1: Infrastructure Smoke Test (Days 1-3)

**Goal:** Prove the system can connect, submit, and track orders.

| Day | Action | Success criteria |
|---|---|---|
| 1 | Connect to paper API, verify account, check balances | API responds, account active, balance correct |
| 1 | Submit a single market buy order (1 share SPY) | Order fills, position appears, stop-loss leg active |
| 1 | Cancel the position (sell 1 share SPY) | Position closed, no orphan orders |
| 2 | Submit a bracket order with stop and target | All 3 orders in correct state |
| 2 | Run full reconciliation | CLEAN report |
| 2 | Kill the process, restart, run reconciliation | Recovers cleanly, position state correct |
| 3 | Run full morning briefing → scan → evaluate → plan pipeline | Pipeline completes without errors |
| 3 | Submit a real strategy-generated trade (human-approved) | Full pipeline works end-to-end |

### Phase 2: Supervised Bot (Weeks 1-4)

**Goal:** Run the full daily cycle with human approval for every trade.

**Operating mode:** Agent proposes, human reviews and approves via CLI.

| What to observe | Why |
|---|---|
| Are the scans finding real setups? | Validates screening logic against live market |
| Are risk calculations correct? | Position sizes, heat calculations, concentration checks |
| Are bracket orders constructed properly? | Stop/target prices make sense, quantities correct |
| Does reconciliation catch real drift? | Prices move; does the system track correctly? |
| Do cron schedules fire reliably? | Morning briefing at 07:00, EOD at 16:15, etc. |
| Do MCP servers respond consistently? | momentum-mcp, Equibles, Finviz uptime |

**Target:** 10-15 supervised trades. All core workflows exercised.
No show-stopping errors.

### Phase 3: Autonomous Bot (Weeks 5-12)

**Goal:** Generate statistical volume. 50+ trades for DEC-15 paper gates.

**Operating mode:** Auto-approval in PAPER mode. All risk gates still active.

| Week | Focus | Expected trades |
|---|---|---|
| 5-6 | Observe autonomous operation, check daily | 5-10 trades/week |
| 7-8 | Begin tracking metrics (expectancy, win rate) | Cumulative 20-30 |
| 9-10 | First strategy performance assessment | Cumulative 35-45 |
| 11-12 | Final paper assessment, promote-to-live decision | Cumulative 50-60+ |

**Weekly check-in items:**
- Review all trades from the week (did the bot follow the strategy?)
- Check reconciliation logs (any mismatches?)
- Review error logs (any recoveries, any unhandled situations?)
- Compare paper performance against SPY benchmark
- Spot-check: would you have approved these trades yourself?

### Phase 4: Paper-to-Live Comparison (After Live Activation)

**Goal:** Validate that live fills match paper expectations.

Keep the paper bot running in parallel with live trading for the first
month. This creates a natural A/B comparison:

| Metric | Paper result | Live result | Acceptable difference |
|---|---|---|---|
| Fill price | Paper fill | Live fill | < 0.3% average |
| Fill rate (limits) | Paper rate | Live rate | Paper will be higher — quantify the gap |
| Slippage | ~0 in paper | Measured live | < 0.2% average |
| Win rate | Paper rate | Live rate | Within 5 percentage points |
| Expectancy | Paper expectancy | Live expectancy | Live > 0 (positive) |

This comparison is the real evidence that paper trading provides:
**a calibration factor** for translating paper metrics to live expectations.

---

## Part 6 — What Paper Trading Cannot Replace

### Things that require live capital to test

1. **Real slippage.** You won't know your actual execution quality until you
   trade with real money, even if it's a small amount.

2. **Psychological pressure.** Paper losses don't hurt. Real losses change
   behavior — you may override the system, skip trades, or chase losses.
   Paper cannot test your discipline.

3. **Limit order fill rates.** If the strategy uses limit entries, paper will
   show a fill rate near 100%. Live will be 60-80%. This is the single
   largest divergence between paper and live.

4. **Market impact on exits.** Selling a losing position in a declining stock
   may get worse fills than paper suggests, especially if the stock is
   thinly traded.

5. **Dividend and corporate action handling.** Paper doesn't simulate
   dividends. You'll need live data to verify the `corporate-action-handler`
   and `tax-tracking` skills work correctly.

### The DX Research Group evidence ladder framing

> "Paper is valuable operational evidence even when its return is
> economically uninformative."
>
> A credible paper report separates at least four denominators:
> - Decision cycles attempted
> - Decisions successfully produced
> - Orders accepted by the paper interface
> - Simulated fills produced by that interface
>
> Collapsing them into "trade success rate" hides where the system failed.

---

## Part 7 — Summary Decision Matrix

| Question | Answer | Confidence |
|---|---|---|
| Can paper run in fully automated bot mode? | **Yes.** Auto-approval for PAPER mode only. All risk gates still enforced. | High |
| Is the paper data useful for system testing? | **Yes — definitive.** Order construction, reconciliation, error recovery, risk gates, cron reliability, state machines. | High |
| Is the paper data useful for strategy testing? | **Partially.** Win rate, regime correlation, holding periods, adherence — yes. Exact returns, Sharpe, limit fill rates — no. | Medium |
| Can paper prove the strategy will be profitable live? | **No.** Paper is necessary but not sufficient. It's one rung on the evidence ladder. | High |
| Is 50+ paper trades enough before live? | **Yes, for operational confidence.** No, for statistical significance of strategy edge (need 100+ for that — but backtesting covers that gap). | Medium |
| Should I keep paper running after going live? | **Yes.** Parallel paper/live comparison provides the calibration factor. | High |

---

## References

- Alpaca Paper Trading docs: https://docs.alpaca.markets/us/docs/paper-trading
- DEC-01 (broker), DEC-05 (strategy), DEC-15 (go-live gates) in `open-decisions.md`
- `promote-to-live` skill for the paper → live transition checklist
- `backtest-strategy` skill for historical validation (separate from paper)
- `reconcile-broker` skill for paper broker reconciliation procedures
- `demo-replay` skill for historical replay (separate from paper and backtest)
