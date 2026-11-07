# Paper and live

Status: **As built.** Decisions: [ADR-0001](../02-architecture/adrs/0001-deterministic-execution-boundary.md) and [ADR-0002](../02-architecture/adrs/0002-paper-live-isolation.md). Broker decision: [ADR-0004](../02-architecture/adrs/0004-multi-broker-architecture.md).

Server mode is `TRADING_MODE` in the web app environment. Unset means PAPER. The Settings screen shows that mode. It does not change it. A badge stored in the browser is not the mode the server uses.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  subgraph paper["Paper"]
    direction TB
    PAgent["Paper Hermes"]
    Web["Web app<br/>TRADING_MODE=PAPER"]
    PBroker(["Alpaca paper endpoint"])
    PAgent ==> Web
    Web ==> PBroker
  end
  subgraph live["Live"]
    direction TB
    LAgent["Live Hermes"]
    LNote["No live web app in this build"]
    LAgent -.-> LNote
  end


  class PAgent,LAgent agent
  class Web web
  class PBroker broker
  class LNote stop

  style paper fill:#ECFEFF,stroke:#0284C7,stroke-width:3px,color:#0C4A6E
  style live fill:#FFF1F2,stroke:#E11D48,stroke-width:3px,color:#9F1239

  linkStyle 0 stroke:#EA580C,stroke-width:3px
  linkStyle 1 stroke:#7C3AED,stroke-width:3px
  linkStyle 2 stroke:#DC2626,stroke-width:2px
```

## Brokers

The web app constructs one adapter at startup.

| Configured environment | Adapter |
|------------------------|---------|
| `ALPACA_KEY_ID` and `ALPACA_SECRET_KEY` | Alpaca. The paper URL is the default |
| Those unset, and `IBKR_GATEWAY_URL` plus `IBKR_ACCOUNT_ID` | Interactive Brokers |
| Neither pair | The process throws. It does not guess |

If the Alpaca URL is a live host and `TRADING_MODE` is PAPER or unset, the Alpaca adapter refuses to construct. Schwab is named in ADR-0004 and has no adapter in this repository.

## Paper

The paper web app is the desk in the sidebar. The paper agent can scan, write briefings, and, when enabled, call auto-trade. Auto-trade chains analysis, a draft proposal, and an approval labeled `bot-mode-auto`. It still passes the same entry preflight as a human approve, including a live quote. It cannot run when the server mode is LIVE.

Paper is for proving the path: scan, brief, approve, fill, reconcile, reflect. A green paper equity curve is not a promotion to live.

## Live

The live agent is a second Hermes sandbox with its own skills and its own config. Startup never schedules auto-trade for that instance. Scan and briefing publish are scheduled only after `ALTOGUARDA_API_KEY` is present in that pod. There is no live web deployment in `deploy/openshift/web/`.

A live entry, when a live server exists, is a human approve of an exact proposal. `bot-mode-auto` is refused by the preflight when `TRADING_MODE=LIVE`. Live credentials stay in the live environment. They are not the paper keys with a different badge.

## What "promotion" means here

ADR-0004 describes paper and live as separate agents. The product does not promote an account by toggling a control in Settings. Turning on live trading is an environment and owner decision, recorded outside the chat window.
