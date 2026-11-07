# UK Market Expansion — Gap Analysis and Implementation Plan

**Status:** DRAFT  
**Date:** 2026-10-31  
**Depends on:** All DEC-01 through DEC-15 (US baseline must be operational first)

---

## Executive Summary

Supporting UK equities on the London Stock Exchange (LSE) is architecturally
feasible — the system was designed with a broker-agnostic adapter contract —
but it is NOT a configuration change. It requires a second broker adapter
(Interactive Brokers), new market data sources, a currency layer, different
tax logic, a separate market calendar, and rethought universe/liquidity
filters. Roughly **60% of the skill logic is reusable as-is**, but the
remaining 40% touches every layer from CONFIG.md to tax-tracking.

---

## Part 1 — What Changes, What Doesn't

### ✅ Fully Reusable (no changes needed)

| Component | Why it transfers |
|---|---|
| AGENTS.md rules | Safety rules are market-agnostic |
| Risk gate logic (portfolio-risk-gate) | Deterministic checks work in any currency |
| Approval hash binding (approve-trade) | SHA-256 payload hash is currency-agnostic |
| Agent conversation patterns | Market-neutral |
| Trade journal structure | Same fields, different currency |
| Audit trail / event format | UUID + hash chain is universal |
| Demo/replay framework | Works with any historical data |
| Weekly/monthly/quarterly review structure | Same process, different data |
| Emergency procedures (logic) | Kill switch, managed closure are broker-agnostic |

### ⚠️ Partially Reusable (needs adaptation)

| Component | What changes | Effort |
|---|---|---|
| Strategy (SEPA/VCP) | Same methodology works on LSE stocks, but universe is different, liquidity is lower, spreads wider | Medium |
| Risk sizing | Same R-multiple math, but currency conversion, pence pricing, different share price ranges | Medium |
| Trailing stops | Same logic, different ATR scales due to pence pricing | Low |
| Scan/screen | Same patterns, different data sources, different volume thresholds | Medium |
| Position management | Same state machine, different broker API calls | Medium |
| Reconciliation | Same logic, different broker API | Medium |
| Notifications | Same channels, different trading hours for schedules | Low |

### 🔴 Requires New Implementation

| Component | Why it's new | Effort |
|---|---|---|
| **IBKR broker adapter** | Completely different API (REST + WebSocket vs Alpaca REST) | **High** |
| **Pence pricing layer** | LSE quotes in pence (100p = £1); all price logic must handle this | **High** |
| **Currency awareness** | GBP account, GBP P&L, optional GBP→USD conversion for comparison | **Medium** |
| **UK tax engine** | CGT, SDRT, Section 104 pooling, bed-and-breakfast rule, ISA awareness | **High** |
| **LSE market calendar** | Different holidays, different hours, different half days | **Medium** |
| **UK market data MCP** | LSEG MCP or lse-data-mcp for LSE-specific data | **Medium** |
| **Settlement T+2** | UK is T+2 until Oct 2027, then T+1 | **Low** |
| **SETSqx awareness** | Less-liquid LSE stocks trade in periodic auctions, not continuous | **Medium** |

---

## Part 2 — The 12 Critical Differences

### 1. Broker: Alpaca → Interactive Brokers

**Alpaca does not support LSE.** Their "London Stock Exchange — Coming soon!"
page has been up since 2025 with no launch date.

**Interactive Brokers (IBKR)** is the only viable option for UK API-based
swing trading:

| Feature | Alpaca (US) | IBKR (UK) |
|---|---|---|
| API | REST, clean, modern | REST Web API + TWS API (legacy) |
| Paper trading | `paper-api.alpaca.markets` | Paper account (DU-prefixed) |
| Bracket orders | `order_class: "bracket"` | Parent/child with `cOID`/`parentId` + `transmit` flag |
| Idempotency | `client_order_id` | `cOID` (24-hour unique, max 64 chars) |
| Order types | Market, limit, stop, stop-limit, trailing, bracket | Same + more (adaptive, TWAP, VWAP, etc.) |
| Commissions | Free (PFOF) | £1-6 per trade (tiered/fixed) |
| Market data | SIP included ($99/mo) | LSE L1 included; L2 extra |
| Account types | Individual, cash | Individual, ISA, SIPP (via IBKR UK) |

**Impact on skills:**
- `execute-entry`: Rewrite order construction for IBKR Web API
- `execute-exit`: Rewrite cancel/replace flow
- `handle-order-error`: IBKR has different error codes and states
- `reconcile-broker`: Different API calls for positions/orders/cash
- `onboard-account`: Different setup procedure

**New ADR required:** ADR-0004 (multi-broker architecture).

### 2. Pence Pricing — The #1 Gotcha

**UK share prices are quoted in pence (GBX), not pounds (GBP).**

| Stock | Price display | What you actually see in API |
|---|---|---|
| Vodafone | 72.50p | `72.50` (in GBX/pence) |
| AstraZeneca | 11,450p | `11450.00` (in GBX/pence) |
| Shell | 2,650p | `2650.00` (in GBX/pence) |

This means:
- A "£100" position in Vodafone at 72.50p = 137 shares (not 1.38 shares)
- Stop distances look huge: a 5% stop on AZN = 572.50p
- All CONFIG.md price thresholds (`UNIVERSE_PRICE_MIN`, `STOP_MAX_PCT`) work
  on percentages, which transfers correctly
- But any absolute price logic (minimum tick size, spread analysis) must be
  currency-aware
- P&L calculations: multiply by quantity, divide by 100 to get pounds
- IBKR API returns prices in the exchange's native currency (pence for LSE)

**Implementation:** Create a `CurrencyContext` that normalizes pence ↔ pounds
for display, P&L, and risk calculations. All internal math in pence; display
and reporting in pounds.

### 3. UK Tax — Fundamentally Different from US

| Concept | US | UK |
|---|---|---|
| **Transaction tax** | None | **0.5% SDRT** on every UK share purchase |
| **Capital gains rate** | Short-term = ordinary income; Long-term = 0/15/20% | **18% (basic) / 24% (higher)** — no holding period distinction |
| **Annual exempt amount** | None (all gains taxed) | **£3,000/year** tax-free (2026/27) |
| **Loss matching** | Wash sale (30 days) | **Bed-and-breakfast rule** (30 days) + **Same-day rule** + **Section 104 pooling** |
| **Cost basis** | Specific lot / FIFO | **Section 104 pool** (average cost of ALL shares of same class) |
| **Tax wrapper** | IRA/401K (different context) | **ISA** (£20K/year, gains fully tax-free) / **SIPP** |
| **Reporting** | Form 8949 / Schedule D | Self Assessment tax return |
| **Tax year** | Calendar year (Jan-Dec) | **6 April – 5 April** |

**Critical differences for the `tax-tracking` skill:**

**Section 104 pooling:** Unlike US FIFO/specific lot, UK pools ALL shares
of the same company into one "Section 104 holding" with an average cost.
When you sell, the gain is calculated against this average cost, not against
specific lots.

**Share matching order (priority):**
1. Shares bought on the **same day** as the sale
2. Shares bought in the **30 days after** the sale (bed-and-breakfast rule)
3. **Section 104 pool** (average cost of remaining shares)

**SDRT impact on strategy:** Every purchase incurs 0.5% stamp duty. This
means:
- Entry cost is effectively 0.5% higher than the fill price
- A 2:1 R:R trade where R = 5% actually needs 5.5% stop distance or 10.5%
  target to maintain the same R:R after SDRT
- Frequent trading is more expensive in the UK
- SDRT does NOT apply to AIM stocks or offshore-domiciled ETFs

**ISA account type:** If the user trades inside a Stocks & Shares ISA:
- No CGT on any gains
- No income tax on dividends
- £20,000 annual subscription limit
- Reduces tax-tracking complexity to just tracking the ISA allowance
- Some ISA platforms support API access (IBKR does NOT offer ISA; would need
  a different provider or manual execution)

### 4. LSE Trading Hours

| Session | US (NYSE) | UK (LSE) |
|---|---|---|
| Pre-market | 04:00-09:30 ET | Auction call from 07:50 GMT |
| Regular session | 09:30-16:00 ET | **08:00-16:30 GMT** |
| Post-market | 16:00-20:00 ET | Closing auction ~16:35 GMT |
| Half days | Close at 13:00 ET | Close at 12:30 GMT |
| Timezone | ET (UTC-5 / UTC-4 DST) | **GMT (UTC+0) / BST (UTC+1 DST)** |

**Impact on Hermes cron blueprints:**

| Blueprint | US schedule | UK schedule |
|---|---|---|
| Morning briefing | `30 8 * * 1-5` (08:30 ET) | `30 6 * * 1-5` (06:30 GMT) |
| EOD review | `15 20 * * 1-5` (16:15 ET) | `45 16 * * 1-5` (16:45 GMT) |
| Reconciliation | `30 20 * * 1-5` (16:30 ET) | `0 17 * * 1-5` (17:00 GMT) |
| Watchlist alerts | `*/15 14-20 * * 1-5` | `*/15 8-16 * * 1-5` |

**DST complexity:** US and UK switch DST on different dates. For ~2 weeks/year,
the time difference between NYSE and LSE shifts. The system must track both
calendars independently, not assume a fixed offset.

**Overlap window:** NYSE and LSE overlap from 09:30-11:30 ET (14:30-16:30
GMT). If the user trades both US and UK markets, this window creates
competing attention demands.

### 5. LSE Market Structure: SETS vs SETSqx

LSE has two trading systems:

**SETS (Stock Exchange Electronic Trading Service)**
- Continuous order-driven market (like NYSE/NASDAQ)
- FTSE 100, FTSE 250, FTSE Small Cap constituents, liquid AIM stocks
- Supports limit, market, stop, iceberg orders
- This is where Altoguarda should trade

**SETSqx (SETS quotes and crosses)**
- Periodic auctions only (08:00, 09:00, 11:00, 14:00, 16:35 GMT)
- Less liquid stocks with or without market makers
- Orders only visible during 10-minute call period before each auction
- **NOT suitable for swing trading** — fills are unpredictable, spreads wide

**CONFIG.md change:**
```
UNIVERSE_LSE_SEGMENTS = SETS only
UNIVERSE_LSE_EXCLUDE = SETSqx, SEAQ, AIM (non-SETS)
```

### 6. Market Data Sources

| Current (US) | UK equivalent | Status |
|---|---|---|
| Alpaca Market Data API | IBKR Market Data API | Available with IBKR account |
| momentum-mcp (101 tools) | **No UK equivalent** | Gap — US-focused screening tools |
| Equibles MCP | **No UK equivalent** | Gap — US SEC filings |
| Finviz MCP | **No UK equivalent** | Gap — US-only screener |
| — | **LSEG MCP** (`api.analytics.lseg.com/lfa/mcp`) | Real-time quotes, historical, news |
| — | **lse-data-mcp** (GitHub) | 15 tools: candles, fundamentals, dividends, splits |

**Critical gap:** momentum-mcp provides 101 tools for US screening and
technicals. There is no equivalent for UK stocks. Options:
1. **IBKR's own screening** — limited but functional
2. **LSEG MCP** — official, but OAuth auth, potentially expensive
3. **lse-data-mcp** — 15 tools, free tier (10 downloads/hour)
4. **Build custom screening** from IBKR historical bar data + local indicator
   calculation (most work, most control)

### 7. Settlement: T+2 → T+1

UK equities settle T+2 in 2026 (T+1 from 11 October 2027 per FCA mandate).

| | US (now) | UK (2026) | UK (from Oct 2027) |
|---|---|---|---|
| Settlement | T+1 | **T+2** | T+1 |
| Buying power impact | Cash available next day | Cash available in 2 days | Cash available next day |
| Free-riding risk | Low | **Higher** — 2 days of unsettled cash | Low |

**Impact:** The `morning-briefing` settlement check and `risk-sizing` buying
power calculation must account for T+2 settlement (and transition to T+1 in
Oct 2027).

### 8. LSE Holidays (Different from NYSE)

UK bank holidays that differ from US:

| UK holiday | Date pattern | NYSE status |
|---|---|---|
| Good Friday | Varies (March/April) | NYSE also closed |
| Easter Monday | Day after Good Friday | **NYSE OPEN** |
| Early May Bank Holiday | First Monday in May | **NYSE OPEN** |
| Spring Bank Holiday | Last Monday in May | **NYSE OPEN** (usually Memorial Day) |
| Summer Bank Holiday | Last Monday in August | **NYSE OPEN** |
| Christmas Eve half day | Dec 24 (12:30 close) | NYSE half day (13:00 ET) |
| Boxing Day | Dec 26 | **NYSE OPEN** |

The `market-calendar` skill needs a separate LSE holiday table.

### 9. Universe and Liquidity

| Filter | US value | UK recommended | Rationale |
|---|---|---|---|
| Min price | $5 (500¢) | 50p | UK stocks trade at lower absolute prices |
| Max price | $500 | 50,000p (£500) | Same in pound-equivalent |
| Min avg volume | 500,000 shares | **200,000 shares** | UK mid-caps trade ~40% of US volume |
| Min market cap | $500M | **£400M** (~$500M equivalent) | Same dollar-equivalent |
| Exchanges | NYSE, NASDAQ | **SETS segment of LSE** | Avoid SETSqx illiquidity |
| Types | Common stock | **Ordinary shares** | UK terminology; exclude preference shares, warrants |

**UK-specific exclusions:**
- Investment trusts (closed-end funds with discount/premium dynamics)
- SETSqx-only stocks (auction-only, illiquid)
- AIM stocks below £100M market cap (too small, too volatile, no SDRT benefit
  doesn't offset the liquidity risk)

### 10. Commissions and Transaction Costs

| Cost | US (Alpaca) | UK (IBKR) |
|---|---|---|
| Commission | $0 | **£1-6 per trade** (tiered pricing) |
| Regulatory fees | ~$0.01 | Included in commission |
| **SDRT** | None | **0.5% on purchases** |
| Market data | $99/mo (SIP) | £0 (L1 included) |
| Currency conversion | N/A | £2 per conversion (if USD account) |

**Total round-trip cost for a £5,000 UK trade:**
- Entry: £25 SDRT + £3 commission = £28
- Exit: £3 commission = £3
- **Total: £31 (0.62% of position)**

Compare US round-trip for $5,000: $0 (commission-free, no tax on purchase).

**Impact on strategy:** The 0.62% round-trip cost means:
- Minimum R must be at least 0.62% to break even
- Strategies with tight stops (< 3%) lose more to friction
- Longer holds are more cost-efficient (amortize SDRT over more days)
- Consider increasing `RR_MINIMUM` for UK from 2.0:1 to 2.5:1

### 11. Dividend Tax Treatment

| | US | UK |
|---|---|---|
| Withholding | 15% on US dividends (treaty rate for UK residents) | 0% (no withholding on UK dividends) |
| Tax rate | Ordinary income rate | 8.75% (basic) / 33.75% (higher) / 39.35% (additional) |
| Allowance | None | £500 dividend allowance (2026/27) |
| ISA | N/A | **No tax on dividends in ISA** |
| Ex-div stop adjustment | Same logic, different amounts | Same logic, different amounts |

### 12. Regulatory Differences

| Rule | US | UK |
|---|---|---|
| Regulator | SEC / FINRA | **FCA** |
| Pattern Day Trader | 3 round-trips in 5 days → PDT flag | **No PDT rule** |
| Uptick rule | Short sale requires uptick (not relevant — long only) | Different (not relevant — long only) |
| Best execution | NBBO (Reg NMS) | **MiFID II best execution** |
| Transaction reporting | Form 8949 | Self Assessment |
| Investor protection | SIPC $500K | **FSCS £85,000** |

---

## Part 3 — Architecture Changes

### Multi-Market Architecture

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  Eng["Strategy engine<br/>market-agnostic SEPA and VCP"]
  US["Market config<br/>US"]
  UK["Market config<br/>UK"]
  Risk["Risk policy"]
  Ok["Approval"]
  Face["Broker adapter interface"]
  Alpaca["Alpaca<br/>US equities"]
  IBKR["IBKR<br/>UK equities"]

  Eng ==> US
  Eng ==> UK
  Eng ==> Risk
  Eng ==> Ok
  US ==> Face
  UK ==> Face
  Risk ==> Face
  Ok ==> Face
  Face ==> Alpaca
  Face ==> IBKR


  class Eng agent
  class US,UK you
  class Risk,Ok ask
  class Face db
  class Alpaca,IBKR broker
```

### CONFIG.md Extension Pattern

Rather than duplicating CONFIG.md, add a market-specific override section:

```markdown
## Market: UK Overrides

These values override the defaults above when trading UK equities.

| Variable | UK Value | Default (US) | Notes |
|----------|----------|-------------|-------|
| `UK_UNIVERSE_PRICE_MIN` | 50p | $5 | Pence pricing |
| `UK_UNIVERSE_AVG_VOLUME_MIN` | 200,000 | 500,000 | Lower UK liquidity |
| `UK_RR_MINIMUM` | 2.5:1 | 2.0:1 | Higher due to SDRT |
| `UK_SETTLEMENT_CYCLE` | T+2 | T+1 | Until Oct 2027 |
| `UK_TRADING_HOURS_START` | 08:00 GMT | 09:30 ET | |
| `UK_TRADING_HOURS_END` | 16:30 GMT | 16:00 ET | |
| `UK_SDRT_RATE` | 0.5% | 0 | Stamp Duty on purchases |
| `UK_CGT_BASIC_RATE` | 18% | N/A | |
| `UK_CGT_HIGHER_RATE` | 24% | N/A | |
| `UK_CGT_ANNUAL_EXEMPT` | £3,000 | N/A | |
| `UK_TAX_YEAR_START` | April 6 | January 1 | |
```

---

## Part 4 — Implementation Plan

### Phase 0: Prerequisites (before any UK work)

- [ ] US system operational in paper for 30+ days
- [ ] Broker adapter contract abstracted (not Alpaca-specific)
- [ ] Currency-agnostic P&L calculation layer built
- [ ] CONFIG.md market override pattern implemented

### Phase 1: IBKR Broker Adapter (4-6 weeks)

| Task | Effort | Blocked by |
|---|---|---|
| IBKR account setup (paper) | 1 day | Account application |
| IBKR Web API authentication + session management | 1 week | API access |
| Implement broker adapter interface for IBKR | 2 weeks | Auth working |
| Bracket order construction (parent/child/transmit) | 1 week | Adapter |
| Order state polling + WebSocket order updates | 1 week | Adapter |
| Paper trading smoke test | 3 days | All above |

**Key difference from Alpaca:** IBKR requires managing session tokens,
handling session expiry/re-auth, and dealing with the `transmit` flag for
atomic bracket submission. More operational complexity.

### Phase 2: UK Market Data (2-3 weeks)

| Task | Effort |
|---|---|
| Evaluate LSEG MCP vs lse-data-mcp vs IBKR data | 3 days |
| Integrate chosen UK data source(s) | 1 week |
| Build UK stock screener (no momentum-mcp equivalent) | 1-2 weeks |
| Validate SEPA/VCP criteria work on UK price/volume data | 3 days |

### Phase 3: Pence Pricing + Currency (1-2 weeks)

| Task | Effort |
|---|---|
| CurrencyContext class (pence↔pounds, display formatting) | 3 days |
| Update risk-sizing for pence-denominated prices | 2 days |
| Update all price display and notification formatting | 2 days |
| SDRT calculation in order cost modeling | 1 day |

### Phase 4: UK Tax Engine (2-3 weeks)

| Task | Effort |
|---|---|
| Section 104 pool cost basis tracker | 1 week |
| Same-day and 30-day bed-and-breakfast matching | 1 week |
| SDRT tracking on all purchases | 2 days |
| CGT annual exempt amount tracking (April-April) | 2 days |
| ISA account type (simplified — no tax tracking needed) | 1 day |

### Phase 5: LSE Calendar + Schedule (1 week)

| Task | Effort |
|---|---|
| UK bank holiday calendar | 2 days |
| UK half-day schedule (12:30 close) | 1 day |
| UK cron blueprint overrides | 2 days |
| Timezone handling (GMT/BST + DST transition) | 2 days |

### Phase 6: Validation (2-3 weeks)

| Task | Effort |
|---|---|
| UK paper trading smoke test (bracket orders on LSE) | 3 days |
| 30-day UK paper soak test | 30 days (calendar) |
| UK-specific backtest (FTSE 250 universe) | 1 week |
| Tax calculation validation against manual examples | 3 days |

**Total estimated effort: 12-18 weeks** (after US system is operational)

---

## Part 5 — Skill-by-Skill Impact Assessment

| Skill | Impact | Changes needed |
|---|---|---|
| `scan-market` | 🔴 Major | Different data sources, different volume thresholds, no momentum-mcp |
| `evaluate-setup` | ⚠️ Medium | Same criteria but validate against UK price patterns |
| `assess-market-regime` | ⚠️ Medium | FTSE 100/250 instead of SPY/QQQ; UK-specific breadth |
| `draft-trade-plan` | ⚠️ Medium | Include SDRT in cost calculation; pence pricing |
| `risk-sizing` | ⚠️ Medium | Pence pricing, IBKR commission, SDRT |
| `execute-entry` | 🔴 Major | IBKR API, bracket order construction, `transmit` flag |
| `execute-exit` | 🔴 Major | IBKR cancel/replace, different order IDs |
| `handle-order-error` | 🔴 Major | Different error codes, different recovery patterns |
| `manage-position` | ⚠️ Medium | Same logic, different broker API calls |
| `reconcile-broker` | 🔴 Major | Entirely different API for positions/orders/cash |
| `approve-trade` | ✅ None | Hash binding is broker-agnostic |
| `validate-data` | ⚠️ Medium | Different MCP servers, different freshness sources |
| `portfolio-risk-gate` | ✅ None | Percentage-based checks are currency-agnostic |
| `morning-briefing` | ⚠️ Medium | Different market hours, different calendar, T+2 |
| `end-of-day-review` | ⚠️ Low | Different time, different broker API |
| `watchlist-alerts` | ⚠️ Medium | Different data sources, pence pricing |
| `emergency-procedures` | ⚠️ Low | Same logic, different broker API |
| `onboard-account` | 🔴 Major | Entirely different account setup (IBKR) |
| `configure-strategy` | ⚠️ Medium | UK-specific CONFIG overrides |
| `tax-tracking` | 🔴 Major | Completely different tax system |
| `market-calendar` | 🔴 Major | Different holidays, hours, half days |
| `corporate-action-handler` | ⚠️ Medium | Same event types, different data sources |
| `backtest-strategy` | ⚠️ Medium | Different data sources, add SDRT to cost model |
| `promote-to-live` | ⚠️ Low | Same process, different broker setup |
| `configure-notifications` | ✅ None | Same channels |
| `audit-trail` | ✅ None | Same format |
| `agent-conversation` | ✅ None | Same patterns |
| `demo-replay` | ⚠️ Low | Point to UK data sources |
| `weekly-review` | ✅ None | Same structure |
| `monthly-review` | ⚠️ Low | Tax lot → Section 104 pool |
| `quarterly-strategy-review` | ✅ None | Same process |
| `explain-performance` | ⚠️ Low | FTSE benchmark instead of SPY |
| `trade-journal` | ✅ None | Same fields |

**Summary:** 6 skills need major rework, 16 need medium/low changes, 12 are
fully reusable as-is.

---

## Part 6 — Risk and Open Questions

### Risks

| Risk | Impact | Mitigation |
|---|---|---|
| IBKR API complexity | Session management more fragile than Alpaca | Extensive paper testing; session keepalive |
| UK liquidity lower | Wider spreads, more slippage | Stricter volume filters; raise min volume |
| SDRT kills short-term trading | 0.5% entry tax makes < 5-day holds expensive | Bias toward longer holds; track cost/trade |
| No momentum-mcp equivalent | Screening capability gap | Build custom screener or adapt LSEG MCP |
| ISA limitation | IBKR doesn't offer ISA for UK | Either accept GIA (taxable) or manual ISA execution |
| Dual timezone complexity | DST transitions, overlapping hours | Robust timezone library (pytz/zoneinfo) |

### Open questions needing owner decision

| Question | Options | Recommendation |
|---|---|---|
| Trade both US and UK simultaneously? | Yes (complex) / UK only / US first then add UK | US first, add UK after 3 months stable |
| Account type: GIA or ISA? | GIA via IBKR (API) / ISA via another provider (manual) | GIA via IBKR for API access; consider ISA for long-term holdings manually |
| Commission tier? | Fixed (£6/trade) or Tiered (£1-3/trade for moderate volume) | Tiered — lower cost for active trading |
| UK strategy: same SEPA/VCP or adapt? | Same methodology / Modified for UK liquidity | Same methodology, tighter universe filters |
| Build custom UK screener? | Yes (control) / Use LSEG MCP / Use lse-data-mcp | lse-data-mcp for MVP; custom later |

---

## Part 7 — Recommendation

### Do not start UK expansion until:

1. US paper trading is running autonomously for 30+ days ✅
2. The broker adapter contract is abstracted from Alpaca-specific calls ❌
3. A CurrencyContext layer exists for multi-currency P&L ❌
4. The CONFIG.md market-override pattern is implemented ❌

### When ready, the build order is:

1. **IBKR adapter** (highest risk, longest lead time)
2. **Pence pricing** (affects everything downstream)
3. **UK tax engine** (fundamentally different from US)
4. **LSE calendar + data** (needed for paper testing)
5. **UK paper soak test** (validate before anything else)

### Estimated total effort: 12-18 weeks of development

This is **after** the US system is operational. Attempting UK support before
the US system is proven would violate the one-change-at-a-time principle
from the quarterly-strategy-review methodology.
