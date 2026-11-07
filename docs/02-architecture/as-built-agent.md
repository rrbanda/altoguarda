# As built: the agent

Status: **As built.** Operator page: [The agent](../manual/the-agent.md). Decision: [ADR-0001](adrs/0001-deterministic-execution-boundary.md).

Hermes runs as an OpenShift Sandbox, one for paper and one for live. The container command is `deploy/openshift/base/startup.yaml.tpl`. Each instance has its own `config.yaml` under `deploy/openshift/paper` or `deploy/openshift/live`.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A","clusterBkg":"#FFF7ED","clusterBorder":"#EA580C","titleColor":"#9A3412"}}}%%
flowchart TB
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef muted fill:#475569,stroke:#1E293B,color:#F8FAFC,stroke-width:3px
  subgraph boot["Every boot"]
    CM["ConfigMaps<br/>config, soul, skills, scripts"]
    Start["startup.sh"]
    Home["Persistent Hermes home"]
    CM ==> Start
    Start ==> Home
  end
  subgraph hands["Who can call the web app"]
    Model["Model<br/>no terminal, no API key"]
    Cron["Cron scripts<br/>pod environment"]
    Model ==>|"text only"| Cron
  end
  Web["Web app API"]

  Home ==> Model
  Home ==> Cron
  Cron ==>|"API key, when the pod has one"| Web


  class CM,Start,Home,Model agent
  class Cron,Web web

  style boot fill:#FFF7ED,stroke:#EA580C,stroke-width:2px,color:#9A3412
  style hands fill:#ECFDF5,stroke:#059669,stroke-width:2px,color:#064E3B

  linkStyle 0 stroke:#EA580C,stroke-width:3px
  linkStyle 1 stroke:#EA580C,stroke-width:3px
  linkStyle 2 stroke:#475569,stroke-width:2px
  linkStyle 3 stroke:#EA580C,stroke-width:3px
  linkStyle 4 stroke:#059669,stroke-width:3px
  linkStyle 5 stroke:#059669,stroke-width:3px
```

The model does not receive the API key. Scripts do, when the pod has one.

## Capability that is off

Startup forces, on every boot:

- `tools.code_execution.enabled = off`
- `tools.file_operations.enabled = off`
- `terminal.enabled = false`
- `terminal.env_passthrough = []`

It deletes `/sandbox/.hermes/skills/execute-entry` and `approve-trade`, and it skips copying those two mounts. Other skills are copied from `/mnt/skill-*` into the Hermes skills directory. The model loads that directory, not the mounts.

## Jobs

Hermes does not schedule the `cronjobs` block in `config.yaml` by itself. `jobs.json` is the schedule. Startup creates a job only when it is missing, then pins the clock to America/New_York.

| Job | Paper | Live |
|-----|-------|------|
| Pre-market scan, no agent | Created when the API key is set | Same rule. Not created when the key is empty |
| Publish briefings, no agent | Created when the API key is set | Same rule |
| Auto-trade, no agent | Created when the API key is set | Never created. The instance name is `altoguarda-live` |
| Morning, watchlist, end of day, weekly | Present on the paper agent from its existing schedule | Not created by the current startup block |
| Monthly and quarterly | Created if missing, even without an API key | Same. They write locally. The publisher is what posts |

When the API key is unset, startup removes scan, publish, and auto-trade from `jobs.json` before the gateway reads it.

The web route `POST /api/discover/auto-trade` is a second lock. It runs only for `TRADING_MODE=PAPER` and `PAPER_AUTO_APPROVE=true`.

## What the agent must not own

Proposals, risk decisions, approvals, orders, the regime label, and the trading gate are written by the web app. Analysis may comment on the regime. The packet tells it the server label is the one that counts. A missing `skill_view` of the analysis skill yields REVIEW, and REVIEW cannot draft a plan.

Runtime skill files are `product-skills/`. The older Redis key list in [runtime agent skills](runtime-agent-skills.md) is not a store the agent should use.
