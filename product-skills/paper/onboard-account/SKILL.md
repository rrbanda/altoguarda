---
name: onboard-account
description: >
  Connect an existing IBKR or Schwab brokerage account for use with
  Altoguarda, configure the trading system and MCP servers, verify
  connectivity to all required services, and run an initial smoke test.
  This is the day-zero setup procedure. Supports IBKR (primary, paper +
  live) and Schwab (secondary, live only). See ADR-0004.
version: 0.2.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Setup, Onboarding, Broker, IBKR, Schwab, Configuration, Swing-Trading]
    related_skills: [configure-strategy, reconcile-broker]
    mode: PAPER
---

# Onboard Account — PAPER MODE

**This skill is loaded ONLY by the paper trading agent. For live account
onboarding, see `live/onboard-account`.**

**This skill runs ONCE when setting up Altoguarda for the first time, or
when connecting a new broker account. It establishes the infrastructure
foundation for all other skills.**

**Supported brokers:** IBKR (primary) · Schwab (secondary). See
[ADR-0004](../../../docs/02-architecture/adrs/0004-multi-broker-architecture.md).
Fidelity is NOT supported (no retail trading API exists).

## Prerequisites

- An existing funded account at IBKR or Schwab.
- For IBKR: IB Gateway or TWS installed and running.
- For Schwab: Developer account at developer.schwab.com with
  Trader API - Individual approved and app in "Ready for use" status.

## Step 1 — Select Broker and Mode

Set broker via environment variables:

| Broker | Paper Trading | Live Trading | Setup |
|--------|--------------|-------------|-------|
| Alpaca | ✅ `paper-api.alpaca.markets` | ✅ `api.alpaca.markets` | **V1 default — recommended** |
| IBKR | ✅ Same API, port 4002 (paper) | ✅ Port 4001 (live) | Alternative — requires local gateway |
| Schwab | ❌ No API paper | ✅ OAuth | Live only — paper via Alpaca |

Per AGENTS.md rule #3: "Default to PAPER/DISABLED in every environment."

**Altoguarda ALWAYS starts in paper mode.** The V1 default uses Alpaca paper
trading (no gateway required). Set `TRADING_MODE=PAPER` (the default).

## Step 2 — Broker Connection Setup

### 2a. Alpaca setup (V1 default — recommended for paper)

1. **Create a free Alpaca account** at https://app.alpaca.markets
2. **Generate API keys** in the Alpaca dashboard → Paper Trading → API Keys.
3. **Copy the Key ID and Secret Key**.

Set environment variables in `.env.local`:
```
ALPACA_KEY_ID=<your key id>
ALPACA_SECRET_KEY=<your secret key>
ALPACA_TRADING_URL=https://paper-api.alpaca.markets/v2
TRADING_MODE=PAPER
```

**CRITICAL**: API keys go in `.env.local` (gitignored), NEVER in source code.

The `AlpacaAdapter` validates the URL against `TRADING_MODE` — it will reject
`api.alpaca.markets` (live) when `TRADING_MODE=PAPER`.

### 2b. IBKR setup (alternative)

1. **Install IB Gateway** (preferred over TWS for unattended operation).
2. **Launch IB Gateway** and log in with IBKR credentials.
   - Select "Paper Trading" mode for initial setup.
   - Note the gateway port (default: 4002 for paper, 4001 for live).
3. **Enable API connections** in IB Gateway configuration:
   - Settings → API → Enable ActiveX and Socket Clients.
   - Note the socket port.
   - Set "Trusted IPs" to `127.0.0.1` only.
4. **Record account ID** — shown in IB Gateway title bar or via API.

Set CONFIG.md:
```
BROKER_PRIMARY = "ibkr"
BROKER_IBKR_GATEWAY_HOST = "127.0.0.1"
BROKER_IBKR_GATEWAY_PORT_PAPER = 4002
BROKER_IBKR_ACCOUNT_ID = "<account_id>"
BROKER_IBKR_CLIENT_ID = 0
```

### 2c. Schwab setup (if Schwab is the intended live broker)

1. **Create developer account** at developer.schwab.com (Individual Developer role).
2. **Request Trader API - Individual** product. Wait for approval (1-2 business days).
3. **Register an app**:
   - Set callback URL to `https://127.0.0.1`.
   - Wait for app status "Ready for use."
   - Copy App Key and Secret.
4. **Complete OAuth flow**:
   - Navigate to authorization URL in browser.
   - Log in to Schwab, authorize the app.
   - Exchange authorization code for tokens.
   - Access token valid 30 minutes; refresh token valid 7 days.
5. **Identify account hash**:
   - Call `GET /trader/v1/accounts/accountNumbers`.
   - Record the `hashValue` for the target account.

Set CONFIG.md:
```
BROKER_PRIMARY = "schwab"  (for live; paper still uses IBKR)
BROKER_SCHWAB_APP_KEY = "<app_key>"  (stored in secrets manager)
BROKER_SCHWAB_APP_SECRET = "<secret>"  (stored in secrets manager)
BROKER_SCHWAB_CALLBACK_URL = "https://127.0.0.1"
BROKER_SCHWAB_ACCOUNT_HASH = "<hash_value>"
```

**CRITICAL**: App key and secret go in the secrets manager (Vault),
NEVER in source code, CONFIG.md, or chat messages.

## Step 3 — MCP Server Configuration

Configure each MCP server in the Hermes agent's MCP configuration:

### 3a. Broker MCP (IBKR or Schwab)

- **Purpose**: All broker operations (orders, positions, account, market data).
- **Implementation**: Broker adapter MCP server wrapping selected broker API.
- **Configuration**:
  - Connection to IB Gateway (IBKR) or Schwab OAuth tokens.
  - Required API endpoints: `/api/portfolio/account`, `/api/portfolio/positions`,
    `/api/orders`, `/api/quotes/{symbol}`, `/api/risk`.

### 3b. Momentum MCP (momentum-mcp)

- **Purpose**: Technical analysis, screening, charting (101 tools).
- **Configuration**:
  - Requires API keys for underlying data providers if applicable.
  - Required tools: `scan_stocks`, `get_technical_indicators`,
    `get_relative_strength`, `get_sector_performance`,
    `fetch_ticker_news`, `get_market_breadth`.

### 3c. Equibles MCP

- **Purpose**: Fundamental data, SEC filings, financial statements.
- **Configuration**:
  - Requires Equibles API key.
  - Required tools: `get_financials`, `get_sec_filings`,
    `get_insider_transactions`, `get_institutional_holdings`.

### 3d. Finviz MCP (optional)

- **Purpose**: Stock screeners, heat maps, sector analysis.
- **Configuration**:
  - May require Finviz Elite subscription for real-time data.

## Step 4 — Connectivity Verification

### 4a. Broker connectivity test

1. Check account data (`/api/portfolio/account`):
   - Verify response includes account ID, status, equity.
   - **Alpaca**: Verify `mode` is `PAPER` (derived from URL). No gateway needed.
   - **IBKR**: Verify connection to correct port (4002 = paper, 4001 = live).
     Paper accounts typically start with "DU".
   - **Schwab**: Verify OAuth token is valid and account hash matches.
   - **CRITICAL**: Confirm this is the paper account for initial setup.

2. Check positions (`/api/portfolio/positions`):
   - Note existing positions (user may have positions in existing account).

3. Check orders (`/api/orders?status=open`):
   - Note any existing open orders.

### 4b. Market data test

1. Get a quote for SPY (`/api/quotes/SPY`):
   - Verify a quote is returned with bid, ask, timestamp.
   - Check the timestamp is recent (within the last trading session).
   - **IBKR**: May need to resolve SPY → `conid` first.

2. Check SPY quote to verify market data:
   - Verify bar data is returned with OHLCV.

### 4c. Momentum MCP test

1. Call a basic screening tool for SPY.
2. Verify the response includes indicator values.

### 4d. Equibles MCP test

1. Call `get_financials` for AAPL.
2. Verify the response includes revenue, earnings data.

### 4e. Data freshness check

- Market data should be from the most recent trading session.
- If data is stale (>24 hours on a trading day), investigate connection.

## Step 5 — Paper Account Smoke Test

Run a complete round-trip order to verify the full workflow:

### 5a. Submit a test order

Place a small bracket order for a highly liquid stock.

**Alpaca format (V1 default):**
```json
{
  "symbol": "SPY",
  "qty": 1,
  "side": "buy",
  "type": "limit",
  "time_in_force": "day",
  "order_class": "bracket",
  "client_order_id": "srb-smoke-test-001",
  "limit_price": "<current bid - $1>",
  "take_profit": { "limit_price": "<current ask + $10>" },
  "stop_loss": { "stop_price": "<current bid - $5>" }
}
```

The limit is set below market so it won't fill immediately.

**IBKR format (alternative):**
```json
{
  "orders": [
    {
      "cOID": "ar-smoke-test-001",
      "conid": 756733,
      "orderType": "LMT",
      "price": "<current bid - $1>",
      "side": "BUY",
      "tif": "DAY",
      "quantity": 1
    },
    {
      "parentId": "ar-smoke-test-001",
      "conid": 756733,
      "orderType": "LMT",
      "price": "<current ask + $10>",
      "side": "SELL",
      "tif": "GTC",
      "quantity": 1
    },
    {
      "parentId": "ar-smoke-test-001",
      "conid": 756733,
      "orderType": "STP",
      "price": "<current bid - $5>",
      "side": "SELL",
      "tif": "GTC",
      "quantity": 1
    }
  ]
}
```

The limit is set below market so it won't fill immediately.
`conid` 756733 = SPY. Resolve via contract lookup if needed.

### 5b. Verify order exists

- Retrieve the order using `cOID` or broker order ID.
- Verify status is `PreSubmitted`, `Submitted`, or equivalent.
- Verify bracket children are linked to parent.

### 5c. Cancel the test order

- Cancel by order ID.
- Verify the order and its children transition to `Cancelled`.

### 5d. Confirm clean state

- Check orders (`/api/orders?status=open`) — no Altoguarda test orders should remain.
- Check positions (`/api/portfolio/positions`) — no change from pre-test state.

### 5e. Record baseline

- Record initial equity as the baseline for performance tracking.
- Note existing positions (these are the user's, not Altoguarda's).

## Step 6 — Initialize Hermes Memory

```
Keys to initialize:
  account:setup_date         → today's date
  account:mode               → PAPER
  account:broker             → ibkr (or schwab for live)
  account:initial_equity     → from account data
  portfolio:positions        → {} (empty — Altoguarda-managed positions)
  portfolio:heat             → 0
  watchlist:_index           → [] (empty)
  strategy:version           → "0.1.0" (initial)
  strategy:config_hash       → hash of CONFIG.md
  reconciliation:last_run    → setup timestamp
  reconciliation:status      → CLEAN
  trading:new_entries_allowed → true
  trading:mode               → PAPER
```

## Step 7 — Session Health Monitoring Setup

Configure alerts for token/session expiry:

- **IBKR**: Monitor IB Gateway connection status. Alert on disconnect.
  Set `BROKER_IBKR_2FA_ALERT_DAY` to remind for weekly 2FA.
- **Schwab**: Monitor OAuth token expiry. Alert at `BROKER_TOKEN_WARNING_HOURS`
  (24h) before refresh token expires. Set `BROKER_SCHWAB_REFRESH_DAY` for
  weekly re-auth reminder.

## Step 8 — Environment Checklist

Present the user with a final checklist:

```
✅ Broker account: connected (IBKR paper / Schwab live)
✅ Credentials: stored in secrets manager (not in source code)
✅ Broker MCP: connected and tested
✅ Market data: fresh quotes available
✅ Momentum MCP: connected and tested
✅ Equibles MCP: connected and tested
✅ Finviz MCP: [connected / skipped]
✅ Smoke test: order lifecycle verified (IBKR paper)
✅ Hermes memory: initialized
✅ Account mode: PAPER (confirmed)
✅ Session monitoring: alerts configured

Initial equity: $X
Account ready for: configure-strategy, assess-market-regime, morning-briefing
```

## What Comes Next

1. Run `configure-strategy` to set risk parameters and universe filters.
2. Run `assess-market-regime` to get the current regime.
3. Run `morning-briefing` to start the daily workflow.

## Pitfalls

- **Wrong account**: Verify account ID matches intended account. IBKR
  paper accounts typically start with "DU". Schwab uses hashed account IDs.
- **IB Gateway not running**: All IBKR API calls require the gateway
  process. If it's down, no trading is possible.
- **Schwab token expiry**: Refresh token expires after 7 days of inactivity.
  If it expires, user must re-authorize in browser.
- **Existing positions**: User may have existing positions in their account.
  Altoguarda tracks only positions IT creates. Reconciliation must
  distinguish Altoguarda positions from user-managed positions.
- **IBKR conid resolution**: IBKR uses contract IDs (integers), not ticker
  symbols. The trading system must resolve symbols to conids.
- **Rate limits**: IBKR: 50 req/sec. Schwab: 120 orders/min.

## Verification

- Account is confirmed PAPER for initial setup (IBKR paper port).
- Credentials are stored securely (not in source code or logs).
- All required MCP servers are connected and returning data.
- Smoke test completed: order submitted, verified, cancelled, state clean.
- Hermes memory initialized with baseline state.
- Session health monitoring is configured and alerting.
- Initial equity recorded as performance baseline.
