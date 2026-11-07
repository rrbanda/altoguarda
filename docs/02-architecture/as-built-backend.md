# As built: the backend

Status: **As built.** Operator page: [How an entry is allowed](../manual/how-an-entry-is-allowed.md).

The backend is the Next.js server in `web/`. There is no separate execution gateway process. Route handlers in `web/src/app/api` call services in `web/src/lib/services`. The broker is chosen once in `web/src/lib/broker/index.ts`.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef cache fill:#475569,stroke:#1E293B,color:#F8FAFC,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  API["Route handlers"]
  Pref{"Entry preflight"}
  Gate[("trading_controls")]
  Risk["Risk checks"]
  Orders["Order service<br/>write-ahead row"]
  Broker(["Alpaca or IBKR"])
  Cache[("Redis quote cache")]
  Audit[("Audit log")]

  API ==> Pref
  Pref ==> Gate
  API ==> Risk
  API ==> Orders
  Orders ==> Broker
  Broker ==> Orders
  API ==> Cache
  API ==> Audit


  class API,Risk,Orders web
  class Pref ask
  class Gate,Audit db
  class Cache cache
  class Broker broker

  linkStyle 0 stroke:#F59E0B,stroke-width:3px
  linkStyle 1 stroke:#0F172A,stroke-width:3px
  linkStyle 2 stroke:#059669,stroke-width:3px
  linkStyle 3 stroke:#059669,stroke-width:3px
  linkStyle 4 stroke:#7C3AED,stroke-width:3px
  linkStyle 5 stroke:#059669,stroke-width:3px
  linkStyle 6 stroke:#475569,stroke-width:3px
  linkStyle 7 stroke:#0F172A,stroke-width:3px
```

## Who may write

| Record | Writer | Store |
|--------|--------|-------|
| Trading gate, peak equity, regime snapshot, reconciliation verdict, freshness | Web services only | PostgreSQL `trading_controls`, one row |
| Job heartbeats | Web background jobs | PostgreSQL `job_heartbeats` |
| Proposals, approvals, orders | Proposal and order services | PostgreSQL |
| Alerts and their dedup key | Alert service | PostgreSQL `alerts.dedup_key` |
| Audit events | Audit writer | PostgreSQL, append-only, hash-chained |
| Display quotes | Quote service, after a broker fetch | Redis `quote:{symbol}`, 5 seconds, or 3 seconds for a batch |
| In-process events | `emitEvent` | Listeners in the process, plus Postgres `NOTIFY` |
| IBKR contract ids | Conid resolver | In-process map, 24 hours |
| IBKR request rate | Rate limiter | In-process token bucket |

The agent is not a writer of any row in the first six lines. It can cause the web app to store a briefing or an analysis run by calling the API. It does not write the gate.

## Background work

`instrumentation.ts` starts `initBackgroundJobs` on the Node.js runtime. On startup the process runs one reconciliation immediately, then on the interval (default 60 seconds). A clean book opens the gate without waiting for the first tick. A critical mismatch closes it immediately. If that first call throws, the row stays as it was. A brand-new row is closed.

Other intervals cover watchlist evaluation, proposal expiry, settlement, time stops, discover promotion, the risk snapshot, and paper bot auto-approve when that mode is on. Heartbeat names are the list in `health-service.ts`.

## Broker

Alpaca is constructed when its key id and secret are set. The default trading URL is the Alpaca paper host. A live Alpaca URL with `TRADING_MODE` paper or unset throws at construction. IBKR is used only when Alpaca is unset and the gateway URL and account id are set. Schwab has no class in `web/src/lib/broker`.

Order submit fetches `broker.getQuote` and runs preflight with `requireQuote` before the bracket. The display cache is not that quote.

## What the older architecture draft says

[implementation-architecture.md](implementation-architecture.md) still describes Redis pub/sub for quotes and a separate event bus design. The code path for quotes is the cache above. The code path for events is in-process listeners and `NOTIFY`. Use this page for the build. Use the draft only as historical design notes.

[system-architecture.md](system-architecture.md) still says the framework and the broker are to be decided, and it draws the execution gateway as its own deployable. In this repository the Next.js server is that path.
