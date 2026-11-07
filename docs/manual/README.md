# Altoguarda product manual

Status: **As built.** This manual describes the product in this repository. Requirement specs remain in [the doc index](../README.md). Accepted decisions remain the ADRs. When a draft spec and this manual disagree, this manual describes the code, and the spec remains the requirement.

## Start here

| Page | What it answers |
|------|-----------------|
| [What Altoguarda is](what-it-is.md) | Who it is for, and what it refuses |
| [A trading day](a-trading-day.md) | From the morning briefing to the reflection |
| [How an entry is allowed](how-an-entry-is-allowed.md) | The checks between Approve and the broker |
| [The agent](the-agent.md) | What Hermes writes, and what it cannot do |
| [Paper and live](paper-and-live.md) | Two modes, two agents, one web app |
| [Safety](safety.md) | The rules that outrank a good story |

## The desk

Every sidebar route. `/approvals` redirects to pending proposals. `/journal` redirects to Reflections.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef book fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  classDef ops fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  subgraph start["Open the day"]
    Overview["Overview"]
    Agent["Agent chat"]
    Brief["Briefings"]
  end
  subgraph find["Find a name"]
    Discover["Discover"]
    Watch["Watchlist"]
    Analysis["Analysis"]
  end
  subgraph decide["Decide"]
    Prop["Proposals"]
    Risk["Risk"]
  end
  subgraph book["The book"]
    Orders["Orders"]
    Pos["Positions"]
    Perf["Performance"]
    Refl["Reflections"]
  end
  subgraph ops["The record"]
    Pipe["Pipeline"]
    Alerts["Alerts"]
    Health["Health"]
    Audit["Audit"]
    Settings["Settings"]
  end

  Overview ==> Discover
  Brief ==> Discover
  Discover ==> Analysis
  Watch ==> Alerts
  Analysis ==> Prop
  Prop ==> Orders
  Orders ==> Pos
  Pos ==> Refl
  Risk -.-> Prop


  class Overview,Prop you
  class Agent,Brief,Analysis agent
  class Discover,Watch,Risk web
  class Orders,Pos,Perf,Refl book
  class Pipe,Alerts,Health,Audit,Settings ops

  style start fill:#EFF6FF,stroke:#1D4ED8,stroke-width:2px,color:#1E3A8A
  style find fill:#FFF7ED,stroke:#EA580C,stroke-width:2px,color:#9A3412
  style decide fill:#ECFDF5,stroke:#059669,stroke-width:2px,color:#064E3B
  style book fill:#F5F3FF,stroke:#7C3AED,stroke-width:2px,color:#4C1D95
  style ops fill:#F1F5F9,stroke:#334155,stroke-width:2px,color:#0F172A
```

| Screen | Route | Requirement |
|--------|-------|-------------|
| [Overview](desk/overview.md) | `/` | AR-F01, AR-F12 |
| [Agent](desk/agent.md) | `/chat` | AR-F14 |
| [Discover](desk/discover.md) | `/discover` | AR-F02, AR-F04 |
| [Watchlist](desk/watchlist.md) | `/watchlist` | AR-F13 |
| [Proposals](desk/proposals.md) | `/proposals` | AR-F06, AR-F08 |
| [Orders](desk/orders.md) | `/orders` | AR-F09, AR-F10 |
| [Positions](desk/positions.md) | `/positions` | AR-F11 |
| [Risk](desk/risk.md) | `/risk` | AR-F07 |
| [Pipeline](desk/pipeline.md) | `/pipeline` | AR-F01 |
| [Analysis](desk/analysis.md) | `/analysis` | AR-F03, AR-F05 |
| [Performance](desk/performance.md) | `/performance` | AR-F12 |
| [Alerts](desk/alerts.md) | `/alerts` | AR-F13 |
| [Briefings](desk/briefings.md) | `/briefings` | AR-F01 |
| [Reflections](desk/reflections.md) | `/reflections` | AR-F12 |
| [Health](desk/health.md) | `/health` | AR-F01 |
| [Audit](desk/audit.md) | `/audit` | AR-F01 |
| [Settings](desk/settings.md) | `/settings` | AR-F01 |
| [Login](desk/login.md) | `/login` | — |

There is no screen for historical strategy tests (AR-F15) or labeled demo replay (AR-F16).

## The system, as built

| Page | What it covers |
|------|----------------|
| [The desk](../02-architecture/as-built-desk.md) | Browser, screens, and what the client is allowed to decide |
| [The agent](../02-architecture/as-built-agent.md) | Hermes, skills, and cron |
| [The backend](../02-architecture/as-built-backend.md) | Web app, PostgreSQL, Redis, broker |

[Source files for the claims in this manual](sources.md).

## How to read the diagrams

Every diagram is Mermaid. The words in the shape are the meaning. Color repeats the role, and the same palette is used on every page.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef cache fill:#475569,stroke:#1E293B,color:#F8FAFC,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  You(["You"])
  Agent["Agent"]
  Web["Web app"]
  DB[("PostgreSQL")]
  Cache[("Redis")]
  Broker(["Broker"])
  Ask{"Decision"}
  Stop["Refused"]

  You ~~~ Agent ~~~ Web ~~~ Ask ~~~ DB ~~~ Cache ~~~ Broker ~~~ Stop


  class You you
  class Agent agent
  class Web web
  class Ask ask
  class DB db
  class Cache cache
  class Broker broker
  class Stop stop

  linkStyle 0 stroke:#1D4ED8,stroke-width:4px
  linkStyle 1 stroke:#EA580C,stroke-width:4px
  linkStyle 2 stroke:#059669,stroke-width:4px
  linkStyle 3 stroke:#F59E0B,stroke-width:4px
  linkStyle 4 stroke:#0F172A,stroke-width:4px
  linkStyle 5 stroke:#475569,stroke-width:4px
  linkStyle 6 stroke:#7C3AED,stroke-width:4px
```

| Color | Role |
|-------|------|
| Blue | You. Clicks, approval, the kill switch |
| Orange | The agent. Briefings, analysis, explanations |
| Green | The web app. Scan, risk, orders |
| Amber | A decision the server makes before anything is sent |
| Slate | PostgreSQL. The gate, proposals, orders, audit |
| Gray | Redis. Display quotes only |
| Purple | The broker |
| Red | Refused. Closed gate, OFF regime, or live auto-approve |
