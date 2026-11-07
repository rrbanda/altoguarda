# A trading day

Status: **As built.** Times are America/New_York, from the briefing screen and the paper agent schedule.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A","clusterBkg":"#FFF7ED","clusterBorder":"#C2410C","titleColor":"#7C2D12"}}}%%
flowchart LR
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  subgraph dawn["Before the open"]
    direction TB
    Scan["Discover scan<br/>8:00 script"]
    Brief["Morning briefing<br/>8:30 agent"]
  end
  subgraph session["The session"]
    direction TB
    Board(["You read the board"])
    Ana["Analysis"]
    Plan(["Draft Plan"])
  end
  subgraph decision["The decision"]
    direction TB
    Prop["Proposal"]
    Ok(["You approve"])
  end
  subgraph after["After the fill"]
    direction TB
    Pos["Position"]
    Eod["End of day 4:15"]
    Ref["Reflection"]
  end

  Scan ==> Board
  Brief ==> Board
  Board ==> Ana
  Ana ==> Plan
  Plan ==> Prop
  Prop ==> Ok
  Ok ==> Pos
  Pos ==> Eod
  Eod ==> Ref


  class Board,Plan,Ok you
  class Brief,Ana,Eod,Ref agent
  class Scan,Prop,Pos web

  style dawn fill:#FFF7ED,stroke:#EA580C,stroke-width:2px,color:#9A3412
  style session fill:#EFF6FF,stroke:#1D4ED8,stroke-width:2px,color:#1E3A8A
  style decision fill:#ECFDF5,stroke:#059669,stroke-width:2px,color:#064E3B
  style after fill:#F5F3FF,stroke:#7C3AED,stroke-width:2px,color:#4C1D95

  linkStyle 0 stroke:#059669,stroke-width:3px
  linkStyle 1 stroke:#EA580C,stroke-width:3px
  linkStyle 2 stroke:#1D4ED8,stroke-width:3px
  linkStyle 3 stroke:#EA580C,stroke-width:3px
  linkStyle 4 stroke:#1D4ED8,stroke-width:3px
  linkStyle 5 stroke:#059669,stroke-width:3px
  linkStyle 6 stroke:#1D4ED8,stroke-width:3px
  linkStyle 7 stroke:#059669,stroke-width:3px
  linkStyle 8 stroke:#7C3AED,stroke-width:3px
```

Analysis is written with the agent. Draft Plan and Approve are yours.

## Before the open

The paper agent runs a no-agent script at 8:00 that asks the web app to scan. The web app owns the SEPA score and the board. At 8:30 the morning briefing job gathers facts with a script, and the agent writes the note. You read it on [Briefings](desk/briefings.md) and the counts on [Overview](desk/overview.md).

If the regime snapshot is OFF, or the trading gate is closed, Discover reports no trade and new entries stop. The board can still be read.

## During the session

You work the [Discover](desk/discover.md) columns.

| Column | Meaning |
|--------|---------|
| Qualified | Valid uptrend structure worth tracking |
| On Deck | Setup forming near a pivot |
| Actionable | Near entry, with a plan you can open |

Open a name in [Analysis](desk/analysis.md). The brief runs technical, fundamental, sentiment, news, debate, and risk phases. When it finishes, Draft Plan is available only for BUY or STRONG_BUY. HOLD, UNDERWEIGHT, SELL, and REVIEW do not create a proposal. The agent does not press this button. During the session the web app also drafts a proposal for up to three Actionable names that already have a completed buy brief from the last seven days. That draft still waits for approval.

[Watchlist](desk/watchlist.md) is the narrower list of names approaching a buy point. It is not the Qualified column. During the session the agent can write a short note for names that are approaching or in the zone. The web app decides the status.

## The decision

[Trade Proposals](desk/proposals.md) shows entry, stop, target, size, and risk. Approve submits the order after the [entry checks](how-an-entry-is-allowed.md). Reject leaves the record. Pending proposals expire.

On paper, two jobs can approve without you clicking. The agent script calls the auto-trade route, and the web process approves proposals it drafted from Discover. Both run only when `TRADING_MODE=PAPER` and `PAPER_AUTO_APPROVE=true`. Both refuse to run when the server mode is LIVE. A human approval on a live server is still a separate, explicit approve.

## After the fill

[Orders](desk/orders.md) shows the bracket. [Positions](desk/positions.md) shows the open trade, the stop, and the target. The app reconciles with the broker about once a minute while it is running, and once immediately on process start.

At 16:15 the end-of-day review is written. At 16:30 a no-agent reconciliation script runs on the paper agent. Weekly, monthly, and quarterly reviews follow the same pattern: a script gathers numbers, the agent writes the briefing, and a publisher posts it when the agent has a web API key.

When the trade settles, [Reflections](desk/reflections.md) holds the thesis outcome and the lesson. Nothing on that screen changes a risk cap.

## If you need to stop

On [Risk](desk/risk.md), the kill switch closes the gate and cancels pending entry orders. Protective stops stay. Opening the gate again requires a clean reconciliation younger than five minutes.
