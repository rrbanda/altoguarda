# What Altoguarda is

Status: **As built.**

Altoguarda is a swing-trading desk for one technically proficient operator trading US-listed stocks and ETFs, long only. A typical hold is about 2–20 trading days. The designated account is one broker account. Margin, short selling, options, and crypto are out of scope.

The job of the product is to shorten the work between "this name might be a setup" and "this exact order is either approved or refused," and to leave a record of both.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"16px","lineColor":"#0F172A","clusterBkg":"#F8FAFC","clusterBorder":"#334155","titleColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef cache fill:#475569,stroke:#1E293B,color:#F8FAFC,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  You(["You"])
  Agent["Hermes<br/>briefings, analysis, explanations"]
  Web["Web app<br/>scan, risk, approval, orders"]
  DB[("PostgreSQL<br/>gate, proposals, orders, audit")]
  Cache[("Redis<br/>quote display cache")]
  Broker(["Alpaca or IBKR"])

  You ==> Web
  Agent ==>|"text the app stores"| Web
  Web ==> DB
  Web ==> Cache
  Web ==>|"approved order"| Broker
  Broker ==>|"positions and fills"| Web


  class You you
  class Agent agent
  class Web web
  class DB db
  class Cache cache
  class Broker broker

  linkStyle 0 stroke:#1D4ED8,stroke-width:3px
  linkStyle 1 stroke:#EA580C,stroke-width:3px
  linkStyle 2 stroke:#0F172A,stroke-width:3px
  linkStyle 3 stroke:#475569,stroke-width:3px
  linkStyle 4 stroke:#7C3AED,stroke-width:3px
  linkStyle 5 stroke:#059669,stroke-width:3px
```

## What it will do

- Keep a living Discover board: Qualified, On Deck, and Actionable.
- Write a multi-perspective Analysis brief and let you draft a plan from a buy conviction.
- Show the proposal, the risk picture, and Approve / Reject.
- Track orders, open positions, and protective brackets.
- Show heat, regime, and a kill switch.
- Publish morning, end-of-day, weekly, monthly, and quarterly briefings when the agent has produced them.
- Record reflections after a trade settles. Those notes do not change risk limits.
- Keep an append-only audit trail you can verify.

## What it will not do

- Place an order because a chat message asked for one.
- Let the model hold broker credentials, run code, or use a shell on the trading agent.
- Treat a cached quote as the price used to approve or submit.
- Treat paper profits as evidence that live trading will work.
- Give investment advice. You are the decision maker on every order.

The charter and the full requirement list are [the product charter](../00-product/product-charter.md) and [the PRD](../00-product/prd.md). Both are still drafts. This page is the product as it runs.
