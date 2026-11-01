---
name: tax-tracking
description: >
  Track tax-relevant trading events: wash sale monitoring with 30-day
  lookback/lookahead, holding period classification (short-term vs long-term),
  cost basis methods (FIFO vs specific lot), realized gain/loss running
  totals, Form 8949 preparation, and tax-loss harvesting opportunities.
  This skill does not provide tax advice — it tracks data for the user's
  tax professional.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Tax, Wash-Sale, Cost-Basis, Capital-Gains, Swing-Trading]
    related_skills: [trade-journal, monthly-review, reconcile-broker, corporate-action-handler]
    mode: LIVE
---

# Tax Tracking

**Tax parameters (`WASH_SALE_WINDOW_DAYS`, `COST_BASIS_METHOD`,
`TAX_HARVEST_SEASON`, `TAX_HARVEST_WAIT_DAYS`, `MAX_ORDINARY_INCOME_OFFSET`)
are in `references/CONFIG.md`.**

**DISCLAIMER: This skill tracks data for tax preparation purposes.
It does NOT provide tax advice. Users should consult a qualified tax
professional for all tax-related decisions. Tax laws change frequently.**

**All dollar amounts tracked here are for the user's own records.
They are NEVER shared in external notifications, chat logs, or
non-secure channels per AGENTS.md rule #7.**

## Concept 1 — Capital Gains Classification

### Short-term capital gains
- Assets held ≤ 1 year (365 days from purchase to sale date).
- Taxed as ordinary income (higher rate).
- All swing trades are short-term (holding period typically 5-20 days).

### Long-term capital gains
- Assets held > 1 year.
- Taxed at preferential rates (0%, 15%, or 20% depending on income).
- Not typical for swing trading, but can occur if a position is held
  longer than planned.

### For Altoguarda swing trading:
- Virtually all gains will be short-term.
- Track holding periods precisely for the rare case a position is held
  past 365 days.

## Concept 2 — Cost Basis Methods

### FIFO (First In, First Out)
- The default method for most brokers including IBKR/Schwab.
- When selling, the oldest shares are considered sold first.
- Simple but may not be tax-optimal.

### Specific lot identification
- You choose which specific shares to sell.
- Can be tax-advantageous (sell the highest-cost shares to minimize gains).
- Requires the broker to support specific lot selection.
- The broker supports FIFO by default; check current API support for
  specific lot identification.

### Tracking cost basis:
For each position, record:
- Purchase date
- Purchase price (per share)
- Quantity
- Commission/fees (usually $0 via the broker)
- Adjusted cost basis (after corporate actions, wash sales)

## Concept 3 — Wash Sale Rules

### The IRS wash sale rule (Section 1091):

If you sell a security at a loss AND repurchase a "substantially identical"
security within 30 CALENDAR days before or after the sale, the loss is
DISALLOWED for tax purposes.

### Important details:
- **30 days BEFORE and 30 days AFTER**: The window is 61 total days
  (30 before + sale day + 30 after).
- **Substantially identical**: Same stock, same class. Also applies to
  options on the same stock and certain ETFs tracking the same index.
- **The loss isn't gone forever**: The disallowed loss is added to the
  cost basis of the replacement shares. You'll eventually recognize it
  when you sell the replacement shares.
- **Applies across accounts**: Wash sales apply even if you sell in one
  account and buy in another (e.g., IRA and taxable).

### Wash sale tracking procedure:

For every trade closed at a loss:

1. Record the loss date and amount.
2. Look back 30 calendar days: was the same symbol purchased?
3. Look ahead: if the same symbol is repurchased within 30 calendar days
   of the loss, the wash sale is triggered.
4. If a wash sale is triggered:

```
wash_sale_record:
  symbol: ticker
  loss_trade:
    sell_date: when loss was realized
    sell_price: per share
    quantity: shares sold
    loss_amount: total loss (disallowed)
  replacement_trade:
    buy_date: when replacement was purchased
    buy_price: per share
    quantity: shares (may be partial match)
  adjustment:
    disallowed_loss: amount that cannot be deducted
    cost_basis_addition: same amount, added to replacement shares' cost basis
    new_adjusted_cost_basis: replacement buy_price + (disallowed_loss / replacement_qty)
    holding_period_carryover: add the original holding period to the replacement
```

### Wash sale alerts:

Before entering a trade (in `execute-entry` pre-checks):
- Check if the symbol was sold at a loss in the past 30 calendar days.
- If yes: ALERT "Entering [SYMBOL] would trigger a wash sale on the
  [DATE] loss of $[AMOUNT]. The loss would be disallowed and added to
  the new cost basis."
- This is informational — the user may still want to enter (the loss
  isn't permanently lost, just deferred).

After exiting at a loss:
- Flag the symbol as "wash sale watch" for 30 calendar days.
- If the user tries to re-enter within the window, show the alert.

## Concept 4 — Running Gain/Loss Tracking

### Per-trade record:

For each closed trade, immediately calculate and store:

```
tax_lot:
  symbol: ticker
  buy_date: entry date
  sell_date: exit date
  holding_days: calendar days
  holding_period: SHORT_TERM | LONG_TERM
  quantity: shares
  cost_basis: buy_price × quantity + fees
  proceeds: sell_price × quantity - fees
  gain_loss: proceeds - cost_basis
  wash_sale_adjustment: disallowed amount (if applicable)
  adjusted_gain_loss: gain_loss + wash_sale_adjustment
  form_8949_box: A (short-term, reported to IRS) | B (short-term, not reported) |
                 D (long-term, reported) | E (long-term, not reported)
```

### Running totals:

Maintain running YTD totals in Hermes memory:

```
tax:ytd_summary:
  year: current year
  
  short_term:
    realized_gains: sum of positive short-term trades
    realized_losses: sum of negative short-term trades (absolute)
    net_short_term: gains - losses
    
  long_term:
    realized_gains: sum of positive long-term trades
    realized_losses: sum of negative long-term trades (absolute)
    net_long_term: gains - losses
    
  wash_sales:
    count: number of wash sale events
    total_disallowed: sum of disallowed losses
    
  total_net_realized: net_short_term + net_long_term
  
  last_updated: timestamp
```

## Concept 5 — Form 8949 Preparation

### What is Form 8949?

IRS Form 8949 reports sales and dispositions of capital assets. Each trade
is a separate line item.

### Data needed per line:

| Column | Data | Source |
|--------|------|--------|
| (a) Description | "100 sh AAPL" | trade record |
| (b) Date acquired | buy date | entry record |
| (c) Date sold | sell date | exit record |
| (d) Proceeds | sell price × qty | broker |
| (e) Cost basis | buy price × qty + adjustments | broker/local |
| (f) Adjustment code | W (wash sale), etc. | local tracking |
| (g) Adjustment amount | wash sale disallowed loss | local tracking |
| (h) Gain or loss | (d) - (e) + (g) | calculated |

### Box classification:

- **Box A**: Short-term, basis reported to IRS (most common for broker-reported trades).
  Broker sends 1099-B with cost basis.
- **Box B**: Short-term, basis NOT reported to IRS.
- **Box D**: Long-term, basis reported.
- **Box E**: Long-term, basis NOT reported.

### Year-end preparation:

In January:
1. Pull all closed trades for the prior tax year.
2. Format each as a Form 8949 line item.
3. Apply wash sale adjustments.
4. Reconcile against the broker's 1099-B:
   - The broker issues 1099-B by mid-February.
   - Compare each trade's reported proceeds and cost basis.
   - Wash sale adjustments on the 1099-B should match local tracking.
5. Produce a summary for the user's tax professional.

## Concept 6 — Tax-Loss Harvesting

### What is tax-loss harvesting?

Selling positions at a loss to offset realized gains, reducing tax liability.

### When to consider:
- Q4 (October-December) is the traditional harvesting season.
- Anytime realized gains are significantly positive and you have
  unrealized losses in the portfolio.
- Maximum deduction against ordinary income (if losses exceed gains):
  $3,000 per year ($1,500 if married filing separately). Excess carries
  forward to future years.

### Harvesting procedure:

1. Check YTD realized gains (from running totals).
2. Identify positions with unrealized losses.
3. For each candidate:
   - Is the loss large enough to matter?
   - Do you still want to own the stock? (If yes, watch for wash sale
     if you plan to repurchase.)
   - Will harvesting trigger a wash sale on a recent purchase?
4. If harvesting: exit the position via `execute-exit`.
5. If you want to maintain market exposure:
   - Buy a similar but NOT substantially identical security.
   - Example: sell AAPL at a loss, buy XLK (tech ETF) to maintain
     sector exposure without triggering a wash sale.
   - Wait 31 days before repurchasing the original stock.
6. Record the harvest in the trade journal with `exit_type: TAX_HARVEST`.

### Harvesting is NOT a reason to take bad trades:
- Never buy a stock just to harvest a future loss.
- Only harvest positions that have genuinely failed as trades.
- The tax benefit is a silver lining, not a strategy.

## Monthly Tax Check (Part of Monthly Review)

Each month:
1. Verify running YTD totals against broker account activity.
2. Check for new wash sale events.
3. Review cost basis reconciliation vs broker.
4. Estimate quarterly tax liability (if applicable for estimated payments).
5. Flag any data quality issues.

## Verification

- Every closed trade has a tax lot record with all Form 8949 fields.
- Running YTD totals are updated after every closed trade.
- Wash sale lookback/lookahead is checked for every loss trade.
- Wash sale adjustments are applied to the replacement shares' cost basis.
- Form 8949 data matches broker 1099-B (reconciled at year-end).
- No sensitive dollar amounts or account details in external notifications.
- Tax-loss harvesting candidates are identified in Q4 monthly reviews.
