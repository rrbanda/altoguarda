# Feature Spec: Execution & Position Lifecycle

**Status:** DRAFT
**Date:** 2026-11-02
**PRD IDs:** AR-F09 (Paper Broker Execution), AR-F10 (Live Broker Execution), AR-F11 (Position Lifecycle)

---

## 1. Purpose

Execution handles the **order submission, tracking, and position management** after a proposal is approved. It ensures every order has a stop-loss, every fill is tracked, and every position is reconciled against the broker as source of truth.

---

## 2. Order Lifecycle

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  classDef mute fill:#475569,stroke:#1E293B,color:#F8FAFC,stroke-width:3px
  New["PENDING_NEW"]
  Sub["SUBMITTED"]
  Part["PARTIALLY_FILLED"]
  Fill["FILLED"]
  Rej["REJECTED"]
  Can["CANCELLED"]
  Exp["EXPIRED"]

  New ==> Sub
  Sub ==> Part
  Part ==> Fill
  Sub -.-> Rej
  Sub -.-> Can
  Sub -.-> Exp


  class New,Sub,Part web
  class Fill go
  class Rej stop
  class Can,Exp mute
```

### Bracket Orders

Every entry order is submitted as a bracket (OCO):
- **Entry**: Limit or market order
- **Stop-loss**: Stop order (protective — never cancelled by kill switch)
- **Take-profit**: Limit order at target price

### WAL (Write-Ahead Log)

Before any broker submission, a WAL record is written to PostgreSQL. If the process crashes mid-submission, the WAL is replayed on startup to determine if the order reached the broker. This prevents the dangerous "did my order go through?" ambiguity.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  Intent[("Write the intent")]
  Send(["Submit to the broker"])
  Reply[("Write the broker id")]
  Crash["On restart<br/>replay, then ask the broker"]

  Intent ==> Send
  Send ==> Reply
  Send -.-> Crash
  Crash -.-> Reply


  class Intent,Reply db
  class Send broker
  class Crash stop
```

---

## 3. Position Management

| State | Meaning |
|-------|---------|
| OPEN | Entry filled, stop active, monitoring |
| PARTIALLY_CLOSED | Some shares sold |
| CLOSED | Fully exited (stop hit, target hit, or manual) |

**Background monitoring:**
- Reconciliation every 60 seconds checks positions against broker
- Stop-loss verification: ensures protective stop exists at broker
- Missing stop detection creates CRITICAL alert

---

## 4. Broker Adapters

| Broker | Adapter | Paper | Live |
|--------|---------|:-----:|:----:|
| Alpaca | `AlpacaAdapter` | ✅ | ✅ |
| IBKR | `IBKRAdapter` | ✅ | ✅ |

Both implement the same `BrokerAdapter` interface:
- `submitOrder`, `cancelOrder`, `getOrderStatus`
- `getPositions`, `getBalances`
- `getQuote`, `getHistoricalBars`
- `getMarketClock`, `getMarketMovers`, `getMostActiveStocks`

Rate limiter wraps all broker calls (200 req/min default).

---

## 5. Trading Mode Enforcement

| Mode | Behavior |
|------|----------|
| `PAPER` | Orders go to paper account only. Default. |
| `LIVE` | Orders go to live account. Requires promotion gates. |
| `DISABLED` | All order submission blocked. Kill switch state. |

Mode is set server-side via environment variable. Cannot be changed by the AI agent or UI selector alone.

---

## 6. Reconciliation

8-step startup sequence + periodic (60s) + EOD:

1. Replay WAL (crash recovery)
2. Fetch broker positions → compare to local
3. Fetch broker orders → compare to local
4. Verify protective stops exist
5. Reconcile cash balances
6. Record discrepancies
7. If CRITICAL discrepancy → close the PostgreSQL trading gate. A clean run opens it only when a kill switch is not active. The gate starts closed.
8. Create alerts for any mismatches

---

## 7. API Routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/orders` | GET | List orders with filters |
| `/api/portfolio/positions` | GET | Open positions from broker |
| `/api/portfolio/account` | GET | Account balances from broker |
| `/api/portfolio/history` | GET | Equity history for charting |
| `/api/market/clock` | GET | Market hours + next open/close |

---

## 8. UI Pages

- **Positions** (`/positions`): Open positions with entry/stop/target, P&L bars, managed-by badges
- **Orders** (`/orders`): Full order lifecycle with state machine visualization, bracket trees

---

## 9. Implementation Status

| Component | Status |
|-----------|--------|
| Order service + state machine | ✅ Built |
| WAL-protected submission | ✅ Built |
| Bracket order building | ✅ Built |
| Alpaca adapter (paper + live) | ✅ Built |
| IBKR adapter | ✅ Built |
| Rate limiter | ✅ Built |
| Trading gate (PostgreSQL decision row) | ✅ Built |
| Reconciliation (startup + periodic + EOD) | ✅ Built |
| Background jobs (60s cycle) | ✅ Built |
| Positions page | ✅ Built |
| Orders page | ✅ Built |
| Kill switch | ✅ Built |
| Live mode promotion gates | ⬜ Not yet built |
