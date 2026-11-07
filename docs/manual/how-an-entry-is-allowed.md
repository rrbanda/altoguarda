# How an entry is allowed

Status: **As built.** Source of the rules: `web/src/lib/trading/decision-rules.ts` and `web/src/lib/services/entry-preflight.ts`.

Creating a proposal, approving one, and submitting the order all ask the same preflight. Approve and submit also require a live broker quote. The price on a chart card is allowed to be the Redis display cache. The price used to approve is not.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart TD
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  Start(["Approve or submit"])
  Auto{"Paper auto-approve<br/>while mode is LIVE?"}
  Gate{"Gate open?"}
  Recon{"Clean reconciliation<br/>under 5 minutes?"}
  Regime{"Regime under 15 minutes<br/>and not OFF?"}
  Quote{"Broker quote<br/>under 60 seconds?"}
  Risk["Heat, count,<br/>same symbol"]
  Send(["Submit to the broker"])
  Stop["Refused"]

  Start ==> Auto
  Auto ==>|"yes"| Stop
  Auto ==>|"no"| Gate
  Gate ==>|"closed"| Stop
  Gate ==>|"open"| Recon
  Recon ==>|"no"| Stop
  Recon ==>|"yes"| Regime
  Regime ==>|"no"| Stop
  Regime ==>|"yes"| Quote
  Quote ==>|"stale or missing"| Stop
  Quote ==>|"fresh"| Risk
  Risk ==> Send


  class Start you
  class Auto,Gate,Recon,Regime,Quote ask
  class Risk web
  class Send broker
  class Stop stop

  linkStyle 0 stroke:#1D4ED8,stroke-width:3px
  linkStyle 1 stroke:#DC2626,stroke-width:3px
  linkStyle 2 stroke:#059669,stroke-width:3px
  linkStyle 3 stroke:#DC2626,stroke-width:3px
  linkStyle 4 stroke:#059669,stroke-width:3px
  linkStyle 5 stroke:#DC2626,stroke-width:3px
  linkStyle 6 stroke:#059669,stroke-width:3px
  linkStyle 7 stroke:#DC2626,stroke-width:3px
  linkStyle 8 stroke:#059669,stroke-width:3px
  linkStyle 9 stroke:#DC2626,stroke-width:3px
  linkStyle 10 stroke:#059669,stroke-width:3px
  linkStyle 11 stroke:#7C3AED,stroke-width:3px
```

Creating a proposal uses the same gate, reconciliation, and regime checks. It does not require the sixty-second quote. That quote is required when you approve and when the order is submitted.

## The gate

One PostgreSQL row, `trading_controls`, is the authority.

| Fact | Where it lives |
|------|----------------|
| Gate open or closed, and why | `trading_controls` |
| Equity peak used for drawdown | `trading_controls`, seeded from the highest stored risk snapshot |
| Regime label and the time it was computed | `trading_controls` |
| Last reconciliation time and whether it was clean | `trading_controls` |
| Quote, position, and order freshness | `trading_controls` |
| Display quotes | Redis keys `quote:{symbol}`, for a few seconds |
| Alert dedup | Unique `alerts.dedup_key`, a five-minute bucket |

Redis does not hold the gate. Flushing Redis does not open or close trading.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  classDef open fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:3px
  Boot["Process start"]
  Row[("PostgreSQL<br/>trading_controls")]
  Recon["Reconciliation"]
  Open["Gate opens"]
  Shut["Gate closed"]
  Kill["Kill switch"]

  Boot ==> Row
  Recon ==>|"clean, and no kill switch"| Open
  Recon ==>|"critical mismatch"| Shut
  Kill ==> Shut
  Open ==> Row
  Shut ==> Row


  class Boot,Recon web
  class Row db
  class Open open
  class Shut,Kill stop

  linkStyle 0 stroke:#0F172A,stroke-width:3px
  linkStyle 1 stroke:#16A34A,stroke-width:3px
  linkStyle 2 stroke:#DC2626,stroke-width:3px
  linkStyle 3 stroke:#DC2626,stroke-width:3px
  linkStyle 4 stroke:#16A34A,stroke-width:3px
  linkStyle 5 stroke:#DC2626,stroke-width:3px
```

A new row starts closed, source STARTUP, until a reconciliation with no critical mismatch opens it. A kill switch stays closed even if that reconciliation is clean. The reason then notes the mismatch if there was one. You can clear a kill switch only when the latest reconciliation is clean and younger than five minutes. If the database cannot be read, the check fails closed.

The regime label is one of RISK_ON, MODERATE, CAUTIOUS, or OFF. The web app computes it from broker tape: SPY and QQQ quotes, SPY moving averages, and a realized-volatility proxy. The agent may discuss the tape in a briefing. It does not write this label. OFF blocks new entries. A missing tape fails the check rather than assuming a moderate day.

## Who is allowed to approve

| Actor | Allowed |
|-------|---------|
| You, signed in, on Trade Proposals | Yes, when the checks pass. On a live server this is the human path |
| Paper auto-trade, `approvedBy` `bot-mode-auto` | Only when the server mode is PAPER and `PAPER_AUTO_APPROVE=true` |
| The same auto-approve while `TRADING_MODE=LIVE` | No |
| The chat agent | No approve and no submit |

Risk checks on the proposal still include portfolio heat, position count, and an existing position in the same symbol. Those sit beside the gate. They do not replace it.

## After the order leaves

The order is written before the broker call. A timeout is reconciled against the broker with the stored id. The app does not blindly send the order again. Fills update positions. Protective stop and target orders are the bracket, not a promise of the fill price.
