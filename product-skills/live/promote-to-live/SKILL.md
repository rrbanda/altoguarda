---
name: promote-to-live
description: >
  Controlled process for transitioning from paper trading to live trading.
  Implements Quality Gate 3 from the delivery spec. Covers performance
  threshold evaluation, security review requirements, live credential
  setup in isolation, the first controlled live test trade, ongoing
  live monitoring, and rollback criteria. This is the most consequential
  decision in the system — it puts real capital at risk.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Live, Promotion, Security, Risk, Swing-Trading]
    related_skills: [onboard-account, configure-strategy, backtest-strategy, emergency-procedures, reconcile-broker]
    mode: LIVE
---

# Promote to Live

**Per AGENTS.md rule #3: "LIVE mode is privileged. Default to PAPER/DISABLED
in every environment. No mode switch based solely on chat text, UI selector
or model output. Enforce hard environment/account separation and verified
human approval for live orders."**

**Per the quality gates (Gate 3): "Owner signs explicit risk/approval rules
and accepted broker limitations. Independent security, risk and operational
review; no unresolved critical/high findings."**

**This skill CANNOT be executed by the agent autonomously. It is a
human-led process with the agent providing analysis and checklists.**

## Prerequisites — ALL Must Be Complete

### P1 — Paper trading track record

| Requirement | Minimum | Status |
|-------------|---------|--------|
| Paper trading duration | `PROMOTE_MIN_PAPER_DAYS` (CONFIG.md) | ☐ |
| Total paper trades | `PROMOTE_MIN_PAPER_TRADES` (CONFIG.md) | ☐ |
| Out-of-sample expectancy | Positive (> 0R per trade) | ☐ |
| Paper profit factor | > 1.0 (at minimum, not losing money) | ☐ |
| Max paper drawdown | < `PROMOTE_MAX_PAPER_DRAWDOWN_PCT` | ☐ |
| Win rate | > 35% (strategy is finding winners) | ☐ |
| Adherence rate | > 90% (following the rules consistently) | ☐ |
| All trade types exercised | Entry, exit, trail, partial, time stop | ☐ |
| Error recovery tested | At least 1 error recovery completed | ☐ |
| Reconciliation clean | Last 5 reconciliations all CLEAN | ☐ |

### P2 — Backtest validation

| Requirement | Status |
|-------------|--------|
| Backtest completed with walk-forward validation | ☐ |
| Out-of-sample results support the strategy | ☐ |
| All biases declared | ☐ |
| Go/no-go decision documented | ☐ |

### P3 — System reliability

| Requirement | Status |
|-------------|--------|
| No unresolved system errors in last 30 days | ☐ |
| Morning briefings running consistently | ☐ |
| End-of-day reviews running consistently | ☐ |
| All MCP servers stable over last 30 days | ☐ |
| Emergency procedures tested (at least tabletop) | ☐ |
| Kill switch tested and verified | ☐ |

### P4 — Security review

| Requirement | Status |
|-------------|--------|
| No credentials in source code, logs, or config files | ☐ |
| API keys stored in secure credential store | ☐ |
| Paper and live credentials are DIFFERENT keys | ☐ |
| Paper and live use DIFFERENT broker endpoints/ports | ☐ |
| Agent cannot access live credentials in paper mode | ☐ |
| No withdrawal/transfer permissions on the API key | ☐ |
| Credential rotation procedure tested | ☐ |
| Notification channels don't leak sensitive data | ☐ |

### P5 — Risk review

| Requirement | Status |
|-------------|--------|
| Risk policy (CONFIG.md) reviewed and approved for live | ☐ |
| Daily loss limit configured and tested | ☐ |
| Drawdown pause configured and tested | ☐ |
| Portfolio risk gate producing correct ALLOW/BLOCK decisions | ☐ |
| Kill switch tested and accessible | ☐ |
| Maximum initial live capital defined | ☐ |

### P6 — Operational review

| Requirement | Status |
|-------------|--------|
| Broker disconnect recovery procedure documented | ☐ |
| After-hours emergency contact defined | ☐ |
| Rollback procedure documented and understood | ☐ |
| Tax tracking set up for live trades | ☐ |
| Broker's web dashboard accessible as backup | ☐ |

## Step 1 — Performance Assessment

Pull data from paper trading history and produce a promotion report:

```
promotion_assessment:
  paper_trading_period: start to end date
  total_trades: count
  
  performance:
    total_return: percentage
    expectancy: R per trade
    win_rate: percentage
    profit_factor: ratio
    max_drawdown: percentage
    sharpe_ratio: value
    
  comparison:
    vs_spy: relative performance
    vs_backtest: actual vs expected
    
  reliability:
    reconciliation_pass_rate: percentage
    error_recovery_success_rate: percentage
    adherence_rate: percentage
    
  readiness_score: 
    prerequisites_met: X of Y
    blocking_items: list of unmet requirements
```

## Step 2 — Live Credential Setup

**This step is performed by the user, NOT the agent.**

### Credential isolation:

1. Generate NEW API keys for the live account in the broker dashboard.
   These must be DIFFERENT from the paper API keys.
2. Store live credentials in a SEPARATE environment variable set:
   ```
   BROKER_MODE=LIVE
   BROKER_IBKR_GATEWAY_PORT=4001  # or Schwab OAuth with live credentials
   BROKER_MODE=LIVE  # IBKR: port 4001; Schwab: api.schwabapi.com
   ```
3. The agent's default configuration MUST point to PAPER.
   Live credentials are only loaded through explicit mode activation.
4. Verify the API key has:
   - Trading permissions (submit/cancel orders)
   - NO withdrawal permissions
   - NO transfer permissions
   - Read-only account access for monitoring

### Environment separation:

| Setting | Paper | Live |
|---------|-------|------|
| Connection | IBKR paper (port 4002) | IBKR live (port 4001) or Schwab live |
| API Key | Paper key | Live key |
| Account ID | Paper account | Live account |
| Credentials | Paper broker credentials | Live broker credentials (separate) |
| Default | YES | NO — explicit activation only |

**Cross-contamination check**: Verify that the paper API key CANNOT
access the live endpoint, and vice versa.

## Step 3 — First Live Test Trade

### Controlled test procedure:

1. **Start small**: Set `RISK_PCT_RISK_ON` to 0.25% (half the normal
   minimum) for the first few live trades.
2. **Choose a liquid stock**: First live trade should be in a highly
   liquid name (SPY, AAPL, MSFT) where fills are reliable and spreads
   are tight.
3. **Run the full pipeline**: Go through the complete workflow:
   scan → evaluate → risk-size → draft plan → approve → execute entry.
4. **Verify every step**:
   - Approval hash was verified.
   - Order submitted to the LIVE endpoint (not paper).
   - Fill confirmed with broker-provided fill details.
   - Protective orders confirmed active.
   - Account shows correct position.
5. **Monitor intensively**: Check the position every hour for the first day.
6. **Run reconciliation**: End-of-day reconciliation must be CLEAN.

### Success criteria for the first live trade:

- Order filled at a reasonable price (within expected slippage).
- Protective orders are active and at correct prices.
- Reconciliation shows the position matches local records.
- No unexpected account charges or issues.
- The user is comfortable with the experience.

### If the first live trade has ANY issues:

- Do NOT proceed with more live trades.
- Investigate the issue thoroughly.
- Fix the root cause.
- Return to paper trading for additional validation if needed.
- Repeat the first live test trade.

## Step 4 — Graduated Exposure

Don't go from 1 test trade to full portfolio immediately.

### Ramp-up schedule:

| Phase | Duration | Risk per trade | Max positions | Purpose |
|-------|----------|---------------|---------------|---------|
| Test | 1 trade | 0.25% | 1 | Verify the pipeline works |
| Early | 1-2 weeks | 0.50% | 2 | Build confidence, verify daily operations |
| Growth | 2-4 weeks | 0.75% | 3-4 | Approach normal operation |
| Normal | Ongoing | Per CONFIG.md | Per CONFIG.md | Full operational parameters |

### Promotion between phases:

Each phase requires:
- All trades in the phase were executed correctly.
- No critical errors or reconciliation mismatches.
- User explicitly approves advancement to next phase.

## Step 5 — Rollback Criteria

### Automatic rollback to paper (block all new live entries):

| Trigger | Action |
|---------|--------|
| Daily loss exceeds `PROMOTE_LIVE_DAILY_LOSS_ROLLBACK_PCT` | Block live entries, manage existing positions with stops |
| Total live drawdown exceeds `PROMOTE_LIVE_MAX_DRAWDOWN_PCT` | Block live entries, consider managed closure |
| System error during live trading | Block until investigated |
| Reconciliation returns MISMATCH_CRITICAL | Block until resolved |
| User requests rollback | Immediate |

### Rollback procedure:

1. Set `trading:mode` to `PAPER` in Hermes memory.
2. Cancel all open live ENTRY orders (NOT protective orders).
3. Verify all open live positions have active stop-loss orders.
4. Existing positions continue to be managed with their stops —
   don't panic sell everything on rollback.
5. Investigate the rollback trigger.
6. Return to paper trading for the strategy.
7. Re-promotion requires going through this skill again.

### Rollback is NOT failure:

Rolling back to paper when something isn't right is the CORRECT action.
It preserves capital while you investigate. The worst outcome is staying
live when you shouldn't be.

## Step 6 — Ongoing Live Monitoring

Once live, additional monitoring requirements:

| Check | Frequency | Purpose |
|-------|-----------|---------|
| Live reconciliation | Every end-of-day | Verify positions match |
| Paper vs live comparison | Weekly | Are live results tracking paper? |
| Slippage analysis | Monthly | Is real slippage within expected bounds? |
| Security audit | Quarterly | Credentials, permissions, access |
| Rollback readiness | Monthly | Can you roll back cleanly right now? |

## Output Format

```
promotion_report:
  assessment_date: today
  
  prerequisites:
    met: count
    total: count
    blocking: list of unmet items
    
  recommendation: READY | NOT_READY | CONDITIONAL
  
  if READY:
    recommended_starting_risk: percentage
    recommended_first_stock: highly liquid name
    recommended_phase: Test
    
  if NOT_READY:
    items_remaining: list with estimated completion
    
  if CONDITIONAL:
    conditions: what must be true before proceeding
    
  rollback_plan: confirmed available
  security_review: PASS | PENDING | FAIL
```

## Verification

- All prerequisites are checked with specific evidence (not assumed).
- Paper trading track record meets minimum thresholds.
- Live credentials are isolated from paper credentials.
- First live trade went through the complete pipeline.
- Graduated exposure plan is followed (not jumped to full risk).
- Rollback criteria are defined and the procedure is tested.
- The user explicitly authorized each phase advancement.
- LIVE mode was NOT activated by chat text or model suggestion alone.
