# The agent

Status: **As built.** Config: `deploy/openshift/paper/config.yaml`, `deploy/openshift/live/config.yaml`, and `deploy/openshift/base/startup.yaml.tpl`.

Hermes is the writing agent. It reads product skills and produces briefings, analysis commentary, and watchlist notes. The web app is the system of record.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A","clusterBkg":"#FFF7ED","clusterBorder":"#EA580C","titleColor":"#9A3412"}}}%%
flowchart LR
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  subgraph model["Model, no shell and no API key"]
    Skills["Product skills"]
    Agent["Hermes"]
  end
  subgraph jobs["Scripts, pod environment"]
    Scripts["Cron scripts"]
  end
  Web["Web app"]
  DB[("PostgreSQL")]

  Skills ==> Agent
  Scripts ==>|"facts, no model"| Web
  Agent ==>|"briefing or analysis text"| Web
  Web ==> DB


  class Skills,Agent agent
  class Scripts,Web web
  class DB db

  style model fill:#FFF7ED,stroke:#EA580C,stroke-width:2px,color:#9A3412
  style jobs fill:#ECFDF5,stroke:#059669,stroke-width:2px,color:#064E3B

  linkStyle 0 stroke:#EA580C,stroke-width:3px
  linkStyle 1 stroke:#059669,stroke-width:3px
  linkStyle 2 stroke:#EA580C,stroke-width:3px
  linkStyle 3 stroke:#0F172A,stroke-width:3px
```

## What the model is allowed to do

On both the paper and the live agent:

- Code execution is off.
- File operations are off.
- The terminal is off.
- The terminal environment passthrough is empty, so the model is not handed the web API key.
- `execute-entry` and `approve-trade` are not copied into the model skill directory. A previous boot's copies are deleted on startup.

Cron scripts still see the pod environment. That is how a scan or a publisher can authenticate. The model does not.

`execute-exit` remains installed as a skill document. With no terminal and no code execution, the model cannot carry out an order from that file. Discretionary exits still go through the web app and your approval.

## What runs without a model

These paper jobs are scripts. They do not ask the model to decide:

| Job | When | What it asks the web app to do |
|-----|------|--------------------------------|
| Pre-market scan | 8:00 weekdays | `POST /api/discover/scan` |
| Auto-trade | 9:30, 11:30, 13:30, 15:30 weekdays | `POST /api/discover/auto-trade` |
| Broker reconciliation | 16:30 weekdays | Reconciliation script |
| Publish briefings | Every 10 minutes | Post a briefing fence already written to disk |

Auto-trade is registered for the paper instance only, and only when `ALTOGUARDA_API_KEY` is set on that agent. The web route then refuses the call unless `TRADING_MODE=PAPER` and `PAPER_AUTO_APPROVE=true`.

The live instance never registers auto-trade. If the live agent has no API key, startup also removes scan and publish jobs instead of leaving them to fail.

## What the model writes

Morning, watchlist, end of day, weekly, monthly, and quarterly jobs gather facts with a script, then ask the model to write from those sections. The prompts tell it not to call curl or the terminal, and to end in a briefing fence. The publisher, not the model, posts that fence.

Analysis on the desk is a web-app call to Hermes for one symbol. The web app builds the context packet, including the server regime label, and tells the model not to replace that label. If the analysis skill was not loaded, the run is marked REVIEW. REVIEW cannot draft a plan.

Chat on `/chat` is the same boundary. You can ask for an explanation. The thread does not approve a proposal or change server mode.

## Skills, in one paragraph

Runtime skills live in `product-skills/`. A trading agent loads the common set plus either the paper set or the live set. Dashboard skills describe screens; they are not the authority for an order. The map for coding agents is [runtime agent skills](../02-architecture/runtime-agent-skills.md). The behavior in this page wins when that map still mentions a Redis keyspace. That keyspace is not used.
