# ADR-0004: Multi-broker architecture — Alpaca (paper) + IBKR / Schwab (live)

**Status:** ACCEPTED (amended 2026-11-01)  
**Date:** 2026-10-31 (amended 2026-11-01)  
**Supersedes:** ADR-0003 (Alpaca as sole broker)

## Amendment — 2026-11-01

### Alpaca retained for paper trading

Alpaca has been **re-added as the primary paper trading broker**. The V1
implementation uses Alpaca's free paper trading API (`paper-api.alpaca.markets`)
for all paper mode operations. This avoids the IBKR IB Gateway requirement
during development and paper testing. Alpaca may also serve as a live broker.

The broker adapter interface now has three implementations:
- **Alpaca** — paper trading (primary, implemented), live trading (supported)
- **IBKR** — paper and live trading (alternative, requires local gateway)
- **Schwab** — live trading only (no API paper trading)

Paper URL safety: the `AlpacaAdapter` rejects live URLs when `TRADING_MODE=PAPER`.
The `mode` field is derived from the URL, not hardcoded.

### Separate agent instances per trading mode

Paper and live modes run as **independent Hermes agent instances**, each loading
only the skills relevant to its mode. This enforces hard separation at the agent
level — not just at the broker adapter level.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  subgraph paper["Paper Hermes"]
    direction TB
    PSkills["common and paper skills"]
    PBroker(["paper-api.alpaca.markets"])
    PSkills ==> PBroker
  end
  subgraph live["Live Hermes"]
    direction TB
    LSkills["common and live skills"]
    LBroker(["IBKR, Schwab, or Alpaca live"])
    LSkills ==> LBroker
  end


  class PSkills,LSkills agent
  class PBroker,LBroker broker

  style paper fill:#ECFEFF,stroke:#0284C7,stroke-width:3px,color:#0C4A6E
  style live fill:#FFF1F2,stroke:#E11D48,stroke-width:3px,color:#9F1239
```

**Why separate instances (not mode flag):**
1. **No mode confusion** — paper agent physically cannot load `live/approve-trade`
   (which requires Ed25519), and the live agent cannot load `paper/approve-trade`
   (which allows auto-approval).
2. **Credential isolation** — each agent instance has access only to its own
   broker credentials via environment variables. The paper agent never sees
   live API keys and vice versa.
3. **Independent deployment** — paper and live agents can be deployed, scaled,
   and restarted independently. A paper agent crash has zero impact on live.
4. **Audit clarity** — every action is tagged with its agent instance, making
   it unambiguous which mode generated an order or approval.
5. **Per AGENTS.md rule #3** — "LIVE mode is privileged. No mode switch based
   solely on chat text, UI selector or model output." Separate instances make
   mode switching impossible — there is no switch, just two different processes.

**Skill folder layout:**
```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef root fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef both fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef paper fill:#0284C7,stroke:#075985,color:#FFFFFF,stroke-width:3px
  classDef live fill:#E11D48,stroke:#9F1239,color:#FFFFFF,stroke-width:3px
  classDef web fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  Root["product-skills"]
  Common["common<br/>both agents"]
  Paper["paper<br/>paper agent only"]
  Live["live<br/>live agent only"]
  Dash["dashboard<br/>web app only"]

  Root ==> Common
  Root ==> Paper
  Root ==> Live
  Root ==> Dash


  class Root root
  class Common both
  class Paper paper
  class Live live
  class Dash web
```

Mode-specific skills (`approve-trade`, `onboard-account`, `configure-strategy`)
have separate paper and live versions with different approval rules, credential
handling, and change controls. See `product-skills/README.md` for the full mapping.

## Context

The original ADR-0003 selected Alpaca Trading API v2 as the sole broker.
The owner requires Altoguarda to work with **existing brokerage accounts**
at Charles Schwab, Fidelity, or Interactive Brokers — not a new
Alpaca-only account. However, Alpaca's free paper trading with no gateway
requirement makes it the practical choice for development and paper mode.

## Broker API Assessment (October 2026)

### ❌ Fidelity — NOT VIABLE

Fidelity has **no public trading API** for retail/individual accounts.
Confirmed by multiple Fidelity representatives in May, June, and July 2026.
Their Terms of Use explicitly prohibit third-party tools built for
"high-speed, automated, or repeated access." Read-only holdings data
is available through aggregators (SnapTrade, Plaid), but order placement
is impossible. **Fidelity cannot be supported.**

### ✅ Charles Schwab — VIABLE (with caveats)

Schwab's Trader API - Individual supports automated trading via REST:

| Capability | Detail |
|---|---|
| API type | REST (OAuth 2.0) |
| Order types | Market, Limit, Stop, Stop-Limit, Trailing Stop, Trailing Stop-Limit |
| Bracket orders | Yes — `TRIGGER` parent → `OCO` child (LIMIT take-profit + STOP stop-loss) |
| Conditional orders | OCO, TRIGGER, TRIGGER→OCO, Contingent |
| Client order ID | No native equivalent — order ID returned via `Location` header on 201 |
| Rate limits | 0-120 orders/min (set during app registration); 120 non-order/min |
| Paper trading API | **NO** — sandbox is synthetic-data only, does not simulate fills |
| thinkorswim paperMoney | Available for manual paper trading but NOT accessible via API |
| Token lifetime | Access: 30 min, Refresh: 7 days (requires human re-auth weekly) |
| Market data | Streaming quotes, historical bars (equities/ETFs only) |
| Account types | Individual, Joint, IRA (API-eligible types) |
| Commissions | $0 equities online, $0.65/contract options |
| International | US only |
| Fractional shares | Not supported via API |

**Critical Schwab limitations:**
1. **No API paper trading** — cannot run PAPER mode through the Schwab API.
   System must use IBKR paper or a simulation layer for paper trading.
2. **7-day token refresh** — requires human login to Schwab every 7 days.
   Weekend gaps can cause token expiry if not refreshed Friday.
3. **Resting orders reserve shares** — position quantity does NOT reflect
   reserved shares. Must cancel resting sell orders before emergency
   liquidation (see Trap 3 in field notes).
4. **No idempotency key** — order ID comes in response, not request. Must
   implement our own deduplication layer.
5. **201 with no body** — order placement returns only a Location header.
   Must follow up with GET to confirm order details.

### ✅ Interactive Brokers — VIABLE (recommended primary)

IBKR's Web API / Client Portal API supports full automated trading:

| Capability | Detail |
|---|---|
| API types | Web API (REST), Client Portal Gateway (REST), TWS API (Java/C++/Python) |
| Order types | Market, Limit, Stop, Stop-Limit, Trailing, VWAP, Adaptive, MOC, LOC |
| Bracket orders | Yes — `cOID` parent + `parentId` children, up to 6 legs |
| OCA groups | Yes — native support |
| Client order ID | Yes — `cOID` field (unique per 24 hours, max 64 chars) |
| Rate limits | 50 req/sec (based on market data lines) |
| Paper trading API | **YES** — same API, different port (TWS: 7497, IBG: 4002) |
| Sandbox | Yes — `qa.interactivebrokers.com` |
| Token lifetime | SSO bearer token (Web API); session-based (Client Portal) |
| Market data | Real-time streaming, historical bars, options, futures, forex |
| Account types | Individual, Joint, IRA, Trust, Corporate |
| Commissions | $0.005/share (min $1, max 1% of trade value) for US equities |
| International | 150+ markets in 33 countries (UK, EU, Asia, etc.) |
| Fractional shares | Supported |
| Smart routing | IBKR SmartRouting for best execution |

**IBKR operational considerations:**
1. **Daily restart** — TWS/IB Gateway restarts once daily. System must handle
   gracefully (quiet period around restart, reconnect, re-subscribe).
2. **Weekly 2FA** — after IBKR's weekend server reset, fresh login with 2FA
   required approximately once per week.
3. **IB Gateway preferred** — lighter than TWS for unattended operation,
   no UI that can be accidentally modified.
4. **Client Portal Gateway** — must run as local process on `localhost:5000`.
   Alternatively, Web API at `api.ibkr.com` (production).
5. **Paper fill simulation** — fills from top of book, no deep book.
   Stops always simulated. Some order types not supported in paper.

## Decision

### Selected: Multi-broker adapter architecture with Alpaca for paper, IBKR/Schwab for live

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef face fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef paper fill:#0284C7,stroke:#075985,color:#FFFFFF,stroke-width:3px
  classDef both fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  classDef live fill:#E11D48,stroke:#9F1239,color:#FFFFFF,stroke-width:3px
  Face["Broker adapter interface"]
  Alpaca["Alpaca<br/>paper and live<br/>bracket order class"]
  IBKR["IBKR<br/>paper and live<br/>native client order id"]
  Schwab["Schwab<br/>live only<br/>no paper API"]

  Face ==> Alpaca
  Face ==> IBKR
  Face ==> Schwab


  class Face face
  class Alpaca paper
  class IBKR both
  class Schwab live
```

### Rationale

1. **IBKR is the recommended primary** because:
   - Full API paper trading (identical API surface, different port)
   - Native `cOID` for idempotent order identification
   - International market support (enables UK expansion per existing plan)
   - No 7-day token refresh burden
   - Smart order routing for better execution
   - Larger product range if ever needed

2. **Schwab is the supported secondary** because:
   - Many US investors already have Schwab accounts
   - Bracket orders work (TRIGGER → OCO structure)
   - $0 commissions on US equities
   - Acceptable for live trading with the caveats documented

3. **Alpaca is retained for paper trading and as a live option** because:
   - Free paper trading with no gateway requirement (simplest setup)
   - Clean REST API with native bracket orders (`order_class: "bracket"`)
   - Long-lived API keys (no weekly re-auth)
   - `client_order_id` for idempotent order tracking
   - Commission-free US equity trading
   - The V1 implementation uses Alpaca as the primary paper broker

4. **Fidelity is not supported** because:
   - No public trading API exists for retail accounts (confirmed Oct 2026)
   - Terms of Use prohibit third-party automated trading tools
   - This is a hard technical limitation, not a preference

### Paper Trading Strategy

| Broker | Paper Trading |
|--------|--------------|
| Alpaca | Free API paper trading at `paper-api.alpaca.markets` — **V1 default** |
| IBKR | Full API paper trading via separate account (port 7497/4002) — alternative |
| Schwab | No API paper trading. Must use Alpaca or IBKR paper for pre-live testing |

**V1 implementation:** All paper trading runs through Alpaca's paper API.
No local gateway required. When ready for live, the user may stay with
Alpaca or switch to IBKR/Schwab by configuring the appropriate adapter.

### Token / Session Management

| Broker | Session Strategy |
|--------|-----------------|
| IBKR | IB Gateway with auto-restart handling. Weekly 2FA alert to owner. |
| Schwab | OAuth refresh token renewed before 7-day expiry. Weekly re-auth alert to owner. Token refresh runs on Friday before market close. |

Both brokers require periodic human authentication. The system must:
1. Monitor token/session health continuously
2. Alert owner well before expiry (24h warning)
3. Fail closed if authentication lapses — no trades, not silent failure
4. Resume automatically after re-authentication

## Impact

### What changes from ADR-0003 (Alpaca)

| Area | Old (Alpaca) | New (IBKR + Schwab) |
|------|-------------|---------------------|
| Broker adapter | Single Alpaca adapter | Broker interface + 2 implementations |
| Paper trading | `paper-api.alpaca.markets` | IBKR paper account (port 7497) |
| Order ID | `client_order_id` (request) | IBKR: `cOID`; Schwab: response Location header |
| Bracket orders | `order_class: "bracket"` | IBKR: `cOID`/`parentId`; Schwab: `TRIGGER`→`OCO` |
| Market data | Alpaca SIP ($99/mo) | IBKR market data (varies by exchange) or keep momentum-mcp |
| Commissions | $0 | IBKR: $0.005/share; Schwab: $0 |
| Token/auth | API key (long-lived) | OAuth/session with periodic re-auth |
| International | US only | IBKR: 150+ markets (enables UK plan) |
| MCP server | Alpaca MCP tools | New IBKR MCP adapter + Schwab MCP adapter needed |

### Skills impacted

| Skill | Change needed |
|-------|---------------|
| `onboard-account` | Rewrite: IBKR/Schwab account connection, not Alpaca provisioning |
| `execute-entry` | Broker-specific bracket order construction |
| `execute-exit` | Broker-specific cancel/replace workflows |
| `handle-order-error` | Broker-specific error codes and recovery |
| `reconcile-broker` | Broker-specific position/order/cash API calls |
| `emergency-procedures` | Broker-specific cancel-all and liquidation (Schwab resting order trap) |
| `validate-data` | New data sources, different freshness characteristics |
| `morning-briefing` | Different account/position API calls |
| `end-of-day-review` | Different reconciliation API |
| `promote-to-live` | IBKR paper → IBKR live (port change) or → Schwab live |
| `dashboard-health` | Monitor IBKR gateway + Schwab token health |

### Specs impacted

All specs (AR-000 through AR-004) reference Alpaca-specific behavior and
must be updated to use the broker adapter interface with broker-specific
implementation notes.

### CONFIG.md changes needed

New parameters:
- `BROKER_PRIMARY` — `ibkr` or `schwab`
- `BROKER_IBKR_GATEWAY_HOST`, `BROKER_IBKR_GATEWAY_PORT`
- `BROKER_IBKR_ACCOUNT_ID`
- `BROKER_SCHWAB_APP_KEY`, `BROKER_SCHWAB_CALLBACK_URL`
- `BROKER_SCHWAB_ACCOUNT_HASH`
- `BROKER_TOKEN_WARNING_HOURS` — hours before expiry to alert (default: 24)
- `BROKER_SESSION_CHECK_INTERVAL_SEC` — health check frequency

## Consequences

### Positive
- Works with existing brokerage accounts (no new account needed)
- IBKR provides better execution quality (smart routing vs PFOF)
- International market expansion already supported by IBKR
- User retains full control of their existing account
- Dual-broker support provides redundancy

### Negative
- More complex broker adapter layer (2 implementations vs 1)
- No existing MCP servers for IBKR/Schwab (must be built or found)
- Schwab's 7-day token refresh requires weekly human interaction
- Schwab has no API paper trading (complicates testing strategy)
- IBKR commissions add cost ($0.005/share vs Alpaca's $0)
- IBKR gateway process must be kept running (operational burden)
- Both brokers require periodic 2FA (unlike Alpaca's long-lived API keys)

### Risks
- Schwab may restrict API access for automated trading (their terms
  emphasize self-directed, not bot-directed, trading)
- IBKR gateway process failure during market hours could prevent trading
- Token expiry during market hours if owner doesn't respond to alerts
- Dual-broker support doubles the integration testing surface

## Sources

- Schwab Developer Portal: https://developer.schwab.com
- Schwab API field notes: https://github.com/Jorg-AI-JorgAI/schwab-trader-api-field-notes
- schwab-py library: https://schwab-py.readthedocs.io
- IBKR Web API: https://www.interactivebrokers.com/docs/web-api
- IBKR Client Portal API: https://www.interactivebrokers.com/campus/ibkr-api-page/web-api-trading/
- Fidelity API status: https://aistocktradingbots.com/blog/fidelity-api/ (confirmed no retail API)
