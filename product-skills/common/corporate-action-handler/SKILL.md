---
name: corporate-action-handler
description: >
  Detect and respond to corporate actions affecting held positions or
  watchlist stocks: stock splits, dividends (ex-date adjustments), mergers,
  spinoffs, symbol changes, and delistings. Adjusts position records, cost
  basis, stop-loss orders, and chart interpretation after each event.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Corporate-Actions, Splits, Dividends, Mergers, Swing-Trading]
    related_skills: [manage-position, reconcile-broker, tax-tracking, watchlist-alerts]
---

# Corporate Action Handler

**Corporate action rules (`CORP_ACTION_CHECK_DAILY`, `SPLIT_STOP_RESUBMIT`,
`EXDIV_STOP_ADJUST`, `EXDIV_STOP_THRESHOLD`, `MERGER_DEFAULT_ACTION`,
`DELISTING_WARNING_ACTION`) are in `references/CONFIG.md`.**

**Corporate actions change the math on your positions. A 2:1 split doesn't
change your portfolio value, but it changes your share count, cost basis
per share, stop price, and target price. If you don't adjust, your stops
and plans are wrong.**

## Corporate Action Types

### Type 1 — Stock Split (Forward)

A company increases its share count and decreases its price proportionally.

**Example**: 4:1 split. You hold 25 shares at $400. After: 100 shares at $100.
Portfolio value unchanged: $10,000 → $10,000.

#### Detection:
- Check `get_positions` via the web app API — The broker auto-adjusts positions
  for splits. Your share count and cost basis will change overnight.
- Monitor financial news and corporate action calendars via momentum-mcp
  or Equibles.

#### Adjustments needed:
1. **Share count**: The broker auto-adjusts. Verify the new count matches
   the split ratio.
2. **Cost basis per share**: Must be divided by the split ratio.
   - Old cost: $400/share → New cost: $100/share (4:1 split)
   - The broker tracks this, but verify.
3. **Stop-loss orders**: CRITICAL — existing GTC stop orders may or may
   not auto-adjust depending on the broker. Via the broker:
   - Open orders are typically cancelled and need to be resubmitted
     with adjusted prices.
   - Check `get_orders` after the split. If stops are cancelled, resubmit
     at the adjusted price: `old_stop / split_ratio`.
4. **Take-profit orders**: Same as stops — check and adjust.
5. **Trade plan records**: Update the entry price, stop price, target price,
   and share count in local records to match the split-adjusted values.
6. **Chart analysis**: Historical chart data auto-adjusts for splits.
   Your technical levels (support, resistance, MAs) should remain
   technically valid. BUT verify — some data providers lag on adjustment.
7. **Watchlist entries**: Update buy points, key levels, and alert prices
   by dividing by the split ratio.

#### Post-split verification:
- Position value is approximately unchanged.
- Shares × new price ≈ old shares × old price.
- Stop-loss order is active at the adjusted price.
- Trade plan R:R calculation still makes sense with adjusted numbers.

### Type 2 — Reverse Stock Split

A company decreases share count and increases price proportionally.

**Example**: 1:10 reverse split. You hold 100 shares at $5. After: 10 shares at $50.

#### Implications:
- Reverse splits often signal a struggling company trying to maintain
  exchange listing requirements (minimum price rules).
- This is usually a NEGATIVE signal for swing traders.

#### Adjustments:
- Same as forward split but inverted: multiply price, divide shares.
- Stop-loss prices must be multiplied by the ratio.
- **Consider exiting**: A reverse split often indicates the stock has
  failed as a swing trade. Review the thesis.

#### Fractional shares:
- If the reverse split creates fractional shares (e.g., 15 shares with
  a 1:10 split = 1.5 shares), the broker pays cash-in-lieu for the fraction.
- The broker may handle this automatically. Verify via `get_positions`.

### Type 3 — Cash Dividend

The company pays a cash dividend per share to holders of record.

#### Key dates:
- **Declaration date**: Dividend announced.
- **Ex-dividend date**: The stock trades "ex" (without) the dividend.
  Price drops by approximately the dividend amount at open.
- **Record date**: Must be a shareholder on this date to receive payment.
- **Payment date**: Cash is deposited.

#### Impact on swing trades:
1. **Price drop on ex-date**: The stock opens lower by roughly the
   dividend amount. This is NOT a stop-loss event — it's mechanical.
   - If your stop is very tight (near the current price), the ex-date
     price drop could trigger your stop unnecessarily.
   - Consider: Is your stop below the expected ex-date adjusted price?
     `adjusted_price = current_price - dividend_amount`
2. **Stop adjustment**: If the stop would be triggered by the ex-date
   drop, lower the stop by the dividend amount for that day.
   - Old stop: $95.00, dividend: $0.50 → Adjusted stop: $94.50
   - Revert to the original stop methodology the next day (the chart
     will adjust and the drop was mechanical, not technical).
3. **Cost basis**: Dividends received reduce your cost basis for tax
   purposes (qualified dividends) or are taxed as income (non-qualified).
   Track via `tax-tracking`.

#### Detection:
- Check dividend calendars via Equibles MCP or momentum-mcp.
- brokerage account will show the dividend in activity/history.

### Type 4 — Merger / Acquisition

The company is being acquired by another company.

#### Scenarios:
- **Cash merger**: You receive cash per share. Position closes automatically.
- **Stock merger**: You receive shares of the acquiring company at a
  conversion ratio. Position symbol changes.
- **Cash + stock merger**: Combination of both.

#### Procedure:
1. When a merger is announced (detection via news/filings):
   - The stock typically jumps to near the offer price.
   - Your stop-loss may no longer be relevant (the stock will trade
     near the deal price until close).
   - Evaluate: exit now at the current price, or hold for the deal to close?
2. **Risk of holding through merger**:
   - Deal may fall through → stock drops back to pre-deal levels.
   - Regulatory review may take months → capital is tied up.
   - For swing traders: usually better to take the gain and move on.
3. **If holding through close**:
   - Cash deal: shares converted to cash automatically. Record the exit.
   - Stock deal: shares converted to new symbol. Update position records
     with new symbol, new share count (based on ratio), new cost basis.
   - The broker handles the conversion. Verify via `get_positions` after
     the effective date.

### Type 5 — Spinoff

The company distributes shares of a subsidiary as a new, separate stock.

#### Procedure:
1. You receive shares of the new company (usually at a ratio).
2. Your cost basis in the original stock is split between the two stocks
   based on their relative market values on the distribution date.
3. You now have TWO positions to manage.
4. **Stop-loss adjustment**: Your original position's value decreased
   (part went to the spinoff). Adjust your stop downward.
5. **New position decision**: Do you want to hold the spinoff?
   - If yes: set up a trade plan with stops and targets.
   - If no: sell the spinoff shares after the distribution.

### Type 6 — Symbol Change

The company changes its ticker symbol (rebranding, merger completion).

#### Procedure:
1. The broker should auto-update the position to the new symbol.
2. Verify via `get_positions` that the position exists under the new symbol.
3. Update all local records, watchlist entries, and trade plans.
4. Verify stop-loss orders are active under the new symbol.
5. Update any chart analysis — historical data should carry over.

### Type 7 — Delisting

The stock is removed from the exchange.

#### Procedure:
1. This is usually preceded by a warning period.
2. **EXIT IMMEDIATELY** when delisting is announced or warned.
3. A delisted stock becomes extremely illiquid (moves to OTC/pink sheets).
4. The broker may not support trading in the OTC-listed stock.
5. If you still hold shares after delisting:
   - Contact broker support.
   - The position may need manual resolution.
6. This should be caught early by scanning corporate action calendars.

## Detection and Monitoring

### Daily corporate action check (part of morning-briefing and end-of-day-review):

For each held position and watchlist symbol:
1. Check for upcoming corporate action dates via Equibles MCP or
   financial calendars.
2. Flag any actions within the next 5 trading days.
3. For dividends: note the ex-date and verify stop adequacy.
4. For splits: prepare adjustment calculations.

### Reconciliation integration:

After any corporate action:
1. Run `reconcile-broker` to verify all positions, share counts, and
   cost bases match.
2. Verify all protective orders are active at correct prices.
3. Update the trade journal with the corporate action impact.

## Output Format

```
corporate_action_record:
  event_type: SPLIT | REVERSE_SPLIT | DIVIDEND | MERGER | SPINOFF |
              SYMBOL_CHANGE | DELISTING
  symbol: affected ticker
  effective_date: when it takes effect
  details:
    ratio: for splits (e.g., "4:1")
    amount: for dividends (e.g., "$0.50")
    new_symbol: for mergers/symbol changes
    conversion_ratio: for stock mergers
    
  position_before:
    shares: count
    cost_basis_per_share: price
    stop_price: level
    target_price: level
    
  position_after:
    shares: adjusted count
    cost_basis_per_share: adjusted price
    stop_price: adjusted level
    target_price: adjusted level
    
  orders_adjusted:
    - list of stop/target orders cancelled and resubmitted
    
  action_taken: ADJUSTED | EXITED | ESCALATED
  reconciliation_status: CLEAN | MISMATCH
```

## Verification

- Corporate action was detected before or on the effective date.
- Position records (shares, cost basis) match broker state after adjustment.
- Stop-loss orders are active at correctly adjusted prices.
- Trade plan R:R is recalculated with adjusted values.
- Tax implications are noted (for dividends, spinoffs, mergers).
- Watchlist entries are updated with adjusted levels.
- Reconciliation passed after the adjustment.
