---
name: configure-strategy
description: >
  Lock in strategy parameters by reviewing and approving CONFIG.md values,
  define the stock universe, set risk limits, and create a versioned snapshot.
  Ensures the user explicitly approves all trading rules before the agent
  operates. Supports parameter tuning through a controlled change process.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Strategy, Configuration, Risk, Parameters, Setup, Swing-Trading]
    related_skills: [onboard-account, risk-sizing, assess-market-regime]
    mode: PAPER
---

# Configure Strategy — PAPER MODE

**This skill is loaded ONLY by the paper trading agent. For live strategy
configuration (locked, versioned), see `live/configure-strategy`.**

**No trading happens until the strategy is explicitly configured and
approved by the user. This skill walks through every section of
CONFIG.md, explains the implications, and records the user's decisions.**

## When to Run

| Trigger | Purpose |
|---------|---------|
| Initial setup (after onboard-account) | First-time configuration |
| User requests parameter change | Modifying an existing setting |
| Quarterly strategy review recommends changes | Periodic tuning |
| After a strategy degradation signal | Responding to poor performance |

## Step 1 — Review Risk Policy Section

Present the current CONFIG.md risk policy values to the user:

### Risk per trade
- `RISK_PCT_RISK_ON` / `RISK_PCT_RISK_ON_NEW` / `RISK_PCT_MAX`:
  Currently set to what values? (see CONFIG.md Risk Policy section)
- Explain: "This is the maximum percentage of your portfolio you risk on
  any single trade. If you have $100,000 and risk is 1%, you'll risk
  $1,000 per trade. Fidelity recommends 1%, Schwab suggests 1-2%.
  Conservative start: 0.5-1%."
- Ask: Does the user want to keep, increase, or decrease?

### Risk scaling by regime
- `RISK_PCT_RISK_ON`, `RISK_PCT_RISK_MODERATE`, `RISK_PCT_RISK_CAUTIOUS`, `RISK_PCT_RISK_OFF`
- Explain: "Your risk per trade adjusts based on market conditions.
  In strong markets you may risk more, in weak markets less.
  OFF should always be 0% (no new trades)."
- Ask: Are the regime-based risk levels acceptable?

### Portfolio heat limit
- `HEAT_MAX_RISK_ON`, `HEAT_MAX_RISK_MODERATE`, `HEAT_MAX_RISK_CAUTIOUS`
- Explain: "Portfolio heat is your total risk across all positions as a
  percentage of equity. With 5 positions at 1% risk each, heat is 5%.
  This caps total exposure."
- Ask: What maximum total risk is comfortable?

### Position concentration
- `POSITION_MAX_PCT_CONSERVATIVE`, `POSITION_MAX_PCT_ABSOLUTE`
- Explain: "How much of your portfolio goes into one stock. Schwab
  recommends 5-10%. Max 20% is a hard cap."
- Ask: What concentration level?

### Maximum positions
- `MAX_POSITIONS_RISK_ON`, `MAX_POSITIONS_RISK_MODERATE`, `MAX_POSITIONS_RISK_CAUTIOUS`
- Explain: "Swing trading works best with focused portfolios. Too many
  positions dilute returns and attention. 5-8 is typical."
- Ask: How many positions at once?

## Step 2 — Review Setup Criteria

Present the setup type thresholds:

### Minimum R:R ratio
- `RR_MINIMUM`, `RR_MARGINAL`, `RR_GOOD`, `RR_EXCELLENT`
- Explain: "A 2:1 ratio means you target $2 of profit for every $1
  of risk. Higher ratios are more selective but find fewer trades.
  2:1 minimum is standard, 3:1 is aggressive."

### VCP/SEPA parameters
- `SEPA_RS_MIN`, `VCP_CONTRACTIONS_MIN`, `VCP_TAPER_RATIO`, `VCP_BREAKOUT_VOLUME_MIN`
- Explain: "These filter which VCP patterns qualify. The RS minimum,
  contraction count, and volume thresholds control selectivity."
- Universe price/volume filters (`UNIVERSE_PRICE_MIN`, `UNIVERSE_AVG_VOLUME_MIN`)
  also affect which stocks are eligible for VCP scans.

### Volume requirements
- `DQ_BREAKOUT_VOLUME_MIN`
- Explain: "Breakout volume should be at least 1.5x the 50-day average.
  Higher means more conviction but fewer signals."

## Step 3 — Define the Stock Universe

### Market cap filter
- `UNIVERSE_MARKET_CAP_MIN`
- Explain: "Which stocks to scan. Small caps are more volatile with
  wider spreads. Large caps are more liquid but may move slower.
  Mid-cap ($2B-$10B) is a common swing trading sweet spot."

### Price filter
- `UNIVERSE_PRICE_MIN`, `UNIVERSE_PRICE_MAX`
- Explain: "Stocks below $10 can be more volatile and have wider spreads.
  Stocks above $500 may require larger position sizes. $10-$500 is
  typical for swing trading."

### Volume filter
- `UNIVERSE_AVG_VOLUME_MIN`
- Explain: "Minimum average daily volume ensures you can enter and exit
  without moving the market. 500,000 shares is a common minimum.
  Lower for small caps, higher for safety."

### Exchange filter
- `UNIVERSE_EXCHANGES`
- Explain: "NYSE and NASDAQ are standard. Some traders exclude AMEX
  for quality. OTC/pink sheets are excluded for safety."

### Sector exclusions
- Any sectors to exclude? (e.g., penny stocks, biotech with binary events)

## Step 4 — Review Holding and Exit Parameters

### Holding period / time stops
- `HOLD_PULLBACK_TIME_STOP`, `HOLD_VCP_TIME_STOP`, `HOLD_BREAKOUT_FAIL_DAYS`,
  `HOLD_PEAD_TIME_STOP`
- Explain: "Maximum days before a time stop triggers, per setup type.
  Swing trades typically run 5-20 days. Longer holds tie up capital."

### Trailing stop methods
- `TRAIL_TRIGGER_MIN_R`, `TRAIL_ATR_BUFFER`, `TRAIL_PARTIAL_PROFIT_AT`,
  `TRAIL_PARTIAL_PCT`, `TRAIL_RUNNER_ADDITIONAL_DAYS`
- Explain: "How the stop moves up as the stock advances. Swing-low
  trails use price structure. ATR trails use volatility. MA trails
  use moving average support."

### Earnings blackout
- `EARNINGS_BLACKOUT_DAYS`, `EARNINGS_CAUTION_DAYS`
- Explain: "Days before earnings when new entries are blocked (blackout)
  or flagged (caution). Earnings events can gap stocks 10-20%."

## Step 5 — Review Market Regime Thresholds

### Breadth thresholds
- `BREADTH_200MA_BULLISH`, `BREADTH_200MA_NEUTRAL`, `BREADTH_200MA_BEARISH`, etc.
- Explain: "What percentage of stocks above their 200-day MA defines
  each regime level. Customizable but defaults are derived from
  historical market analysis."

### VIX thresholds
- `VIX_ELEVATED`, `VIX_HIGH`
- Explain: "VIX levels that shift the regime. VIX above 20 is elevated
  (reduce risk), above 30 is high (minimal exposure)."

## Step 6 — Approval and Snapshot

### Present the complete configuration:

Display a summary table of ALL parameters with their approved values.
Group by section for readability.

### Require explicit approval:

"These parameters will govern all trading decisions. Please confirm:
1. You understand each parameter and its implications.
2. You approve these values for [PAPER/LIVE] trading.
3. You understand these can be changed later via this same process."

### Create a versioned snapshot:

After approval:
1. Record the approved configuration with:
   - Version number (increment from last version)
   - Timestamp of approval
   - Hash of the configuration
   - Who approved (user identifier)
2. Store in Hermes memory:
   ```
   strategy:version      → "0.2.0"
   strategy:config_hash  → SHA-256 of CONFIG.md content
   strategy:approved_at  → timestamp
   strategy:approved_by  → user reference
   ```
3. If CONFIG.md values were changed, update the file.

## Step 7 — Parameter Change Process

When changing a single parameter (not full reconfiguration):

### Change request:
1. Identify the parameter to change.
2. State the current value and proposed new value.
3. Explain why the change is proposed (performance data, market conditions,
   user preference).

### Impact analysis:
- Which skills are affected by this parameter?
- Does the change increase or decrease risk?
- Would any current positions or watchlist entries be affected?
- Example: changing `RISK_PCT_RISK_ON` from 0.75% to 1% means
  existing positions keep their original risk, but new positions use 1%.

### Approval:
- User explicitly approves the change.
- Single parameter changes don't require full reconfiguration.

### Version increment:
- Increment the minor version (0.2.0 → 0.2.1).
- Log the specific change, timestamp, and approval.
- Update CONFIG.md if applicable.

### Rule: ONE change at a time
- Per quarterly-strategy-review: only change one parameter at a time.
- Wait for sufficient trades (at least 20) to evaluate the impact
  before making another change.
- This prevents confounding variables in performance analysis.

## Strategy Version History

Maintain a version log in Hermes memory:

```
strategy:history → [
  {
    version: "0.1.0",
    date: "2026-10-31",
    changes: "Initial configuration",
    approved_by: "user"
  },
  {
    version: "0.2.0",
    date: "2026-11-15",
    changes: "Increased RISK_PCT_RISK_ON from 0.5% to 0.75%",
    reason: "20 trades at 0.5% with positive expectancy, ready to scale",
    approved_by: "user"
  }
]
```

## Verification

- Every CONFIG.md parameter has been presented and explained to the user.
- The user explicitly approved the configuration (not assumed/defaulted).
- A versioned snapshot was created with hash and timestamp.
- The strategy version is stored in Hermes memory.
- For parameter changes: only one parameter changed at a time.
- Impact analysis was performed before any parameter change.
