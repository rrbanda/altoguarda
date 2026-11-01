---
name: portfolio-risk-gate
description: >
  Deterministic portfolio-level risk gate that can veto any order. Enforces
  daily P&L loss limits, max drawdown pause, total exposure caps, sector
  concentration limits, and correlation-adjusted heat checks. Returns ALLOW,
  BLOCK, or REQUIRES_REVIEW. This is the "Risk Manager" from the agent
  orchestration spec — pure deterministic policy, not LLM judgment.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Risk, Portfolio, Gate, Policy, Deterministic, Swing-Trading]
    related_skills: [risk-sizing, approve-trade, execute-entry, emergency-procedures, configure-strategy]
---

# Portfolio Risk Gate

**Per AGENTS.md rule #4: "Treat capital as at risk. Fail closed when
quotes, permissions, execution state, portfolio data, risk inputs or
account identity are uncertain."**

**Per the architecture: "Risk policy engine — pure deterministic decisions
and policy versioning." Per agent-orchestration.md: "Risk Manager:
deterministic gate, NOT a prompt-only LLM reviewer; can veto any order."**

**This skill is a HARD GATE. If it returns BLOCK, the order does not
proceed. No override exists except changing the policy via
`configure-strategy` with user approval.**

## When This Gate Is Checked

| Trigger | What's evaluated |
|---------|-----------------|
| Before every new entry approval | Full portfolio impact assessment |
| Before adding to a position | Updated exposure check |
| Start of each trading day | Daily loss limit reset, drawdown check |
| After any position exit | Recalculate heat and exposure |
| After significant market move | Dynamic risk assessment |
| On regime change | Regime-adjusted limits |

## Gate Checks — Evaluated in Order

All checks must PASS for the gate to return ALLOW. The first BLOCK stops
evaluation (fail fast).

### Check 1 — Account status

```
IF account.status ≠ ACTIVE → BLOCK("account_not_active")
IF account.trading_blocked = true → BLOCK("trading_blocked")
IF account.account_blocked = true → BLOCK("account_blocked")
```

### Check 2 — Daily loss limit

Track today's realized + unrealized P&L change.

```
daily_pnl = (current_equity - today_opening_equity)
daily_pnl_pct = daily_pnl / today_opening_equity × 100

IF daily_pnl_pct < -DAILY_LOSS_LIMIT_PCT → BLOCK("daily_loss_limit")
IF daily_pnl_pct < -DAILY_LOSS_WARNING_PCT → REQUIRES_REVIEW("approaching_daily_limit")
```

The daily loss limit is a HARD STOP for the day. When triggered:
- No new entries for the remainder of the trading day.
- Existing positions keep their stop-loss orders (don't panic sell).
- Alert the human.
- The limit resets at the next market open.

### Check 3 — Maximum drawdown pause

Track equity relative to the all-time high watermark.

```
drawdown_pct = (high_watermark - current_equity) / high_watermark × 100

IF drawdown_pct > MAX_DRAWDOWN_PAUSE_PCT → BLOCK("drawdown_pause")
IF drawdown_pct > MAX_DRAWDOWN_WARNING_PCT → REQUIRES_REVIEW("drawdown_elevated")
```

When the drawdown pause triggers:
- No new entries until equity recovers to within `DRAWDOWN_RESUME_PCT`
  of the high watermark, OR the user explicitly resets the high watermark
  (acknowledging the drawdown and choosing to continue).
- Existing positions managed with current stops.
- This is a more severe version of the daily loss limit — it persists
  across days.

### Check 4 — Portfolio heat (total risk exposure)

Calculate the sum of all open position risks:

```
portfolio_heat = Σ (risk_per_share × shares) for each position
portfolio_heat_pct = portfolio_heat / current_equity × 100

proposed_heat = portfolio_heat + proposed_trade_risk
proposed_heat_pct = proposed_heat / current_equity × 100

regime_heat_limit = lookup CONFIG.md for current regime:
  RISK_ON → HEAT_MAX_RISK_ON
  MODERATE → HEAT_MAX_RISK_MODERATE
  CAUTIOUS → HEAT_MAX_RISK_CAUTIOUS
  OFF → 0%

IF proposed_heat_pct > regime_heat_limit → BLOCK("heat_exceeded")
IF proposed_heat_pct > regime_heat_limit × 0.8 → REQUIRES_REVIEW("heat_near_limit")
```

### Check 5 — Position concentration

```
proposed_position_value = entry_price × quantity
proposed_concentration = proposed_position_value / current_equity × 100

IF proposed_concentration > POSITION_MAX_PCT_ABSOLUTE → BLOCK("concentration_exceeded")
IF proposed_concentration > POSITION_MAX_PCT_CONSERVATIVE → REQUIRES_REVIEW("concentration_elevated")
```

### Check 6 — Sector concentration

```
existing_sector_positions = count positions in same sector as proposed trade
proposed_sector_count = existing_sector_positions + 1

IF proposed_sector_count > MAX_POSITIONS_SAME_SECTOR → BLOCK("sector_concentration")

existing_industry_positions = count positions in same industry
proposed_industry_count = existing_industry_positions + 1

IF proposed_industry_count > MAX_POSITIONS_SAME_INDUSTRY → BLOCK("industry_concentration")
```

### Check 7 — Total position count

```
current_positions = count of open positions
proposed_total = current_positions + 1

regime_position_limit = lookup CONFIG.md for current regime:
  RISK_ON → MAX_POSITIONS_RISK_ON (upper bound)
  MODERATE → MAX_POSITIONS_RISK_MODERATE (upper bound)
  CAUTIOUS → MAX_POSITIONS_RISK_CAUTIOUS
  OFF → 0

IF proposed_total > regime_position_limit → BLOCK("max_positions")
```

### Check 8 — Correlation check

```
FOR each existing position:
  IF same_sector(existing, proposed) OR high_correlation(existing, proposed):
    adjusted_risk = existing_risk × (1 - CORRELATION_REDUCTION_PCT/100)
    IF existing hasn't been reduced already, flag for review

IF number_of_correlated_positions ≥ 3 → REQUIRES_REVIEW("correlation_cluster")
```

### Check 9 — Per-trade risk limit

```
trade_risk_pct = total_risk_dollars / current_equity × 100

IF trade_risk_pct > RISK_PCT_MAX → BLOCK("per_trade_risk_exceeded")
```

This is the absolute hard cap. Even if the user wants to risk more,
this gate blocks it.

### Check 10 — Buying power

```
IF account.buying_power < proposed_position_value → BLOCK("insufficient_buying_power")
```

### Check 11 — Regime gate

```
IF current_regime = RISK_OFF → BLOCK("regime_off_no_entries")
```

When the regime is RISK_OFF, no new entries are allowed. Period.
This is non-negotiable per the strategy.

### Check 12 — Data quality gate

```
data_quality = validate-data overall_status

IF data_quality = UNAVAILABLE → BLOCK("data_unavailable")
IF data_quality = STALE → BLOCK("data_stale")
```

## Gate Output

```
risk_gate_result:
  timestamp: when the check ran
  
  decision: ALLOW | BLOCK | REQUIRES_REVIEW
  
  checks:
    account_status: PASS | BLOCK
    daily_loss_limit: PASS | WARNING | BLOCK
    drawdown_pause: PASS | WARNING | BLOCK
    portfolio_heat: PASS | WARNING | BLOCK
    position_concentration: PASS | WARNING | BLOCK
    sector_concentration: PASS | BLOCK
    position_count: PASS | BLOCK
    correlation: PASS | WARNING
    per_trade_risk: PASS | BLOCK
    buying_power: PASS | BLOCK
    regime: PASS | BLOCK
    data_quality: PASS | BLOCK
    
  block_reasons: list of reason codes (if any)
  warning_reasons: list of warning codes (if any)
  
  portfolio_state:
    current_equity: dollar value
    daily_pnl: dollar and percentage
    drawdown_from_hwm: percentage
    portfolio_heat: percentage
    open_positions: count
    regime: current
    
  proposed_impact:
    new_heat: projected heat after trade
    new_position_count: projected count
    new_sector_exposure: sector breakdown
    
  policy_version: CONFIG.md hash
  risk_gate_version: skill version
```

## REQUIRES_REVIEW Handling

When the gate returns REQUIRES_REVIEW (not BLOCK):
- The trade is not automatically blocked but requires extra human attention.
- Present the warning reasons to the user in the approval flow.
- The user can still approve, but must acknowledge the warnings.
- Log that the approval was granted despite warnings.

Warnings do NOT auto-escalate to BLOCK. They're informational guardrails,
not hard limits.

## Daily Loss Limit State Machine

```
NORMAL → APPROACHING (daily P&L < -WARNING threshold)
         → TRIGGERED (daily P&L < -LIMIT threshold)
         → RESET (next market open)

TRIGGERED state persists until next market open.
No mechanism to override during the day.
```

Track in Hermes memory:
```
risk_gate:daily_loss:
  date: today
  opening_equity: from get_account at market open
  current_pnl: recalculated on each check
  status: NORMAL | APPROACHING | TRIGGERED
  triggered_at: timestamp (if triggered)
```

## Drawdown State Machine

```
NORMAL → WARNING (drawdown > WARNING threshold)
         → PAUSED (drawdown > PAUSE threshold)
         → RESUMED (equity recovers to within RESUME threshold, OR user resets HWM)
         
PAUSED state persists across days until recovery or reset.
```

Track in Hermes memory:
```
risk_gate:drawdown:
  high_watermark: peak equity
  hwm_date: when peak was set
  current_drawdown_pct: from peak
  status: NORMAL | WARNING | PAUSED
  paused_at: timestamp (if paused)
  resume_threshold: equity level needed to resume
```

## Policy Versioning

The risk gate uses the current CONFIG.md values. When CONFIG.md is updated
via `configure-strategy`:
- The new values take effect immediately.
- The old policy version is logged.
- This ensures traceability: "at the time of this trade, the risk policy
  was version X with these limits."

## What This Skill Does NOT Do

- Does NOT size positions (that's `risk-sizing`).
- Does NOT approve trades (that's `approve-trade`).
- Does NOT exercise judgment — it's pure math and comparisons.
- Does NOT manage positions (that's `manage-position`).
- Does NOT have exceptions or overrides (except drawdown HWM reset).

## Verification

- Every gate check produces a deterministic result (same inputs → same output).
- BLOCK decisions include specific reason codes.
- Daily loss limit resets at market open (not at midnight).
- Drawdown pause persists across days until recovery or explicit reset.
- Portfolio heat includes ALL open positions (none missed).
- Sector/industry classification is accurate for all positions.
- Policy version is recorded with every gate check.
- No order reached the broker when the gate returned BLOCK.
