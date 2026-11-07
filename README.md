<p align="center">
  <h1 align="center">Altoguarda</h1>
  <p align="center">
    A swing-trading desk for one operator. The agent explains and drafts.<br/>
    The web app checks risk, records your approval, and talks to the broker.
  </p>
</p>

<p align="center">
  <a href="docs/manual/README.md"><strong>Product manual</strong></a> ·
  <a href="docs/manual/a-trading-day.md"><strong>A trading day</strong></a> ·
  <a href="docs/manual/how-an-entry-is-allowed.md"><strong>How an entry is allowed</strong></a> ·
  <a href="docs/manual/safety.md"><strong>Safety</strong></a> ·
  <a href="docs/README.md"><strong>Spec index</strong></a>
</p>

---

## What it is

Altoguarda is a long-only desk for US stocks and ETFs. A typical hold is about 2–20 trading days. It keeps a pipeline of setups, writes a decision brief, and turns your click into a sized proposal. No order is sent because a model said so.

You approve the exact proposal. Deterministic code sizes the risk, checks the gate, and submits through the broker adapter. Paper is the default. Live is a separate server mode and needs your sign-off.

The product manual is [docs/manual](docs/manual/README.md). Requirement specs and accepted decisions stay in [docs](docs/README.md).

## How a name becomes an order

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"16px","lineColor":"#0F172A","clusterBkg":"#ECFDF5","clusterBorder":"#047857","titleColor":"#064E3B"}}}%%
flowchart LR
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  You(["You"])
  Discover["Discover board"]
  Analysis["Analysis brief"]
  Proposal["Trade proposal"]
  Gate{"Entry checks"}
  Broker(["Broker"])
  Stop["Refused"]

  You ==> Discover
  Discover ==> Analysis
  Analysis ==>|"Draft Plan"| Proposal
  You ==>|"Approve"| Gate
  Gate ==>|"allowed"| Broker
  Gate -.->|"closed, stale, or OFF"| Stop


  class You you
  class Discover,Analysis,Proposal web
  class Gate ask
  class Broker broker
  class Stop stop

  linkStyle 0 stroke:#1D4ED8,stroke-width:3px
  linkStyle 1 stroke:#059669,stroke-width:3px
  linkStyle 2 stroke:#059669,stroke-width:3px
  linkStyle 3 stroke:#1D4ED8,stroke-width:3px
  linkStyle 4 stroke:#7C3AED,stroke-width:3px
  linkStyle 5 stroke:#DC2626,stroke-width:3px
```

Draft Plan is your button on the Analysis screen. The agent does not create the proposal by itself. During the session the web app can also draft a proposal for up to three Actionable names that already have a recent BUY or STRONG_BUY brief. Approve is your button on Trade Proposals. Paper can auto-approve only when `PAPER_AUTO_APPROVE=true` and the server mode is PAPER: the in-process job approves proposals the desk drafted from Discover, and the agent's auto-trade route approves inside that request. Both are refused when the server mode is LIVE.

## What you do, and what the agent does

| You | The agent | The web app |
|-----|-----------|-------------|
| Read the morning briefing and the Discover board | Writes briefings, analysis, and explanations | Scans, scores, and stores the pipeline |
| Open Analysis and press Draft Plan when the brief is a buy | Does not press Draft Plan | Creates the proposal from that click, and can draft from a recent buy brief on an Actionable name |
| Approve or reject the proposal | Does not approve or submit | Checks the gate, the quote, and the risk rules, then sends the order |
| Use the kill switch on Risk | Cannot open the gate or hold broker keys | Cancels pending entry orders and leaves protective stops in place |

## Safety, in the order you meet it

- The server starts in paper unless `TRADING_MODE=LIVE` is set in the environment. The browser cannot switch it.
- New entries need an open gate, a clean reconciliation younger than five minutes, a regime snapshot younger than fifteen minutes, and a regime other than OFF.
- Approve and order submit also need a live broker quote younger than sixty seconds. The quote cache on screen is not that price.
- A kill switch closes the gate. Turning it off requires a clean, fresh reconciliation.
- A stop order does not guarantee the fill price.
- Reflections record what happened. They do not change the risk caps.

Details: [How an entry is allowed](docs/manual/how-an-entry-is-allowed.md) and [Safety](docs/manual/safety.md).

## What is running

| Surface | State |
|---------|--------|
| Paper desk: Discover through Audit | In the web app |
| Paper Hermes agent: briefings, watchlist notes, reviews | In the paper agent config |
| Paper scan, briefing publish, and auto-trade scripts | Scheduled only when the agent has a web API key. Auto-trade still requires `PAPER_AUTO_APPROVE=true` on the web app |
| Live Hermes agent | Separate sandbox. It does not schedule auto-trade. Scan and publish wait until that agent has its own web API key |
| Live web app | Not in this build |
| Schwab adapter | Accepted in ADR-0004, not implemented |
| Historical backtest and demo replay screens | Specified as AR-F15 and AR-F16, no pages |

## Run it locally

Node.js 20+, npm, and Podman or Docker. An [Alpaca paper account](https://app.alpaca.markets/) is the broker used by default. Interactive Brokers is the other adapter, and it needs a local gateway.

```bash
git clone https://github.com/rrbanda/altoguarda.git
cd altoguarda
podman compose up -d          # or: docker compose up -d
cd web
npm install
cp ../.env.example .env.local
```

Put your Alpaca paper key and secret in `web/.env.local`. Set `SESSION_SECRET` and `AUTH_SECRET` to long random strings. `DATABASE_URL` and `REDIS_URL` in the example already match Compose. Leave `TRADING_MODE=PAPER` and `ALPACA_TRADING_URL` on the paper host.

Next.js reads `.env.local`. The schema push reads the environment, so export `DATABASE_URL` for that command:

```bash
export DATABASE_URL=postgresql://altoguarda:altoguarda_dev@localhost:5432/altoguarda
npx drizzle-kit push
npm run dev
```

Open [http://localhost:3456](http://localhost:3456). If `AUTH_PASSPHRASE_HASH` is empty, the local passphrase is `altoguarda`. That default is for this machine only.

The local database password above is the Compose development password. It is not a paper-account or cluster credential.

## Where to read next

| You want | Read |
|----------|------|
| The desk, screen by screen | [Product manual](docs/manual/README.md) |
| Why an order was allowed | [How an entry is allowed](docs/manual/how-an-entry-is-allowed.md) |
| Paper and live | [Paper and live](docs/manual/paper-and-live.md) |
| How the UI, agent, and backend fit | [As-built architecture](docs/02-architecture/as-built-desk.md) |
| Requirements and accepted decisions | [Docs index](docs/README.md) |
| Rules for coding agents | [AGENTS.md](AGENTS.md) |

## Disclaimer

Personal educational and research use. This is not financial advice, not a registered advisory service, and not a recommendation to buy or sell any security. Trading can lose money. You are responsible for every order.

Stop orders do not guarantee execution at the stop price. Software can be wrong. Paper results can differ from live results.

## License

[MIT](LICENSE) © 2026 Raghu Banda
