# Paper Mode Gap Analysis — Full System

**Date:** 2026-11-01
**Method:** Codebase audit of all three components + infrastructure verification.

---

## System Architecture

```
User ──→ Portal (chat UI) ──→ Hermes Agent (OpenShift) ──→ Web App API ──→ Broker (Alpaca)
                                     │                          │
                                     │                     PostgreSQL + Redis
                                     │
User ──→ Web Dashboard (direct) ─────┘
```

Three independent components that must all work together:

| Component | Location | Role |
|-----------|----------|------|
| **Hermes Agent** | OpenShift (`altoguarda-paper`) | AI brain — runs skills, cron, MCP tools |
| **Portal** | `/workspace/portal/` | Chat UI — assistant-ui frontend to Hermes |
| **Web App** | `/workspace/AlphaRadar/web/` | Trading dashboard + API backend for agent |

---

## Component 1: Hermes Agent (OpenShift)

### Status: ✅ DEPLOYED AND RUNNING

```
altoguarda-paper    1/1 Running
altoguarda-live     1/1 Running
```

| What | Status |
|------|--------|
| Paper namespace + pods | ✅ Running |
| Live namespace + pods | ✅ Running |
| Dashboard URL | ✅ https://altoguarda-paper-altoguarda-paper.apps.ocp.qn6c5.sandbox1388.opentlc.com |
| API Server URL | ✅ https://altoguarda-paper-api-altoguarda-paper.apps.ocp.qn6c5.sandbox1388.opentlc.com |
| Skills (34 product-skills) | ✅ Mounted as ConfigMaps |
| Soul (personality/instructions) | ✅ Deployed |
| Cron scripts | ✅ Deployed (morning, eod, reconciliation, watchlist, performance) |
| Secrets (API keys, passwords) | ✅ Deployed (not in git) |
| Namespace isolation | ✅ Paper ≠ Live |

### Gaps: NONE for deployment. Agent is running.

**However:** The agent's skills reference the web app API (`/api/portfolio/account`,
`/api/orders`, `/api/quotes/{symbol}`, etc.). The agent cannot execute trades
until the web app API is running and accessible from OpenShift.

---

## Component 2: Portal (Chat Frontend)

### Status: ✅ FULLY BUILT

| What | Status |
|------|--------|
| Chat route (route.ts) | ✅ 854 lines — both API mode and WebSocket mode |
| Hermes client (hermes-client.ts) | ✅ Auth, REST proxy, cookie management |
| Thread adapter | ✅ List, rename, archive, delete, fetch |
| History adapter | ✅ Load messages, tool call rendering |
| Thread list + thread UI | ✅ assistant-ui components |
| Two connection modes | ✅ OpenAI API (`/v1/chat/completions`) + WebSocket JSON-RPC |
| Tool call rendering | ✅ tool.start, tool.complete, tool.generating |
| Subagent rendering | ✅ subagent.start, subagent.complete, subagent.progress |
| Reasoning/thinking | ✅ reasoning.delta rendering |
| Rate limiting | ✅ 20 req/min |
| Agent config | ✅ Configurable model, rate limits, enable/disable |

### Gaps

| # | Gap | Severity | Fix |
|---|-----|----------|-----|
| P1 | `.env` not configured with paper agent URLs | Config | Set `AGENT_BASE_URL`, `AGENT_API_KEY`, `AGENT_MODEL` or `HERMES_DASHBOARD_URL`, `HERMES_AUTH_PASSWORD` |
| P2 | Portal not deployed (runs locally only?) | Deploy | Deploy to Vercel or run `npm run dev` locally |

### Verify

```bash
cd /workspace/portal
# Set env vars pointing to paper agent
echo 'CHAT_MODE=chat
AGENT_BASE_URL=https://altoguarda-paper-api-altoguarda-paper.apps.ocp.qn6c5.sandbox1388.opentlc.com/v1
AGENT_API_KEY=<from-secret>
AGENT_MODEL=altoguarda-paper' > .env.local
npm run dev
# Open http://localhost:3000 → chat with the agent
```

---

## Component 3: Web App (Trading Dashboard + API)

### Status: ⚠️ BUILT BUT NOT TESTED

| What | Lines | Status |
|------|-------|--------|
| TypeScript compilation | — | ✅ Zero errors (`tsc --noEmit` passes) |
| UI Pages | 17 pages | ✅ All wired to SWR hooks (zero mock imports) |
| API Routes | 30 routes | ✅ All wired to real services |
| Services | 18 (3,076 LOC) | ✅ Real implementations |
| Broker: Alpaca adapter | 599 lines | ✅ Full trading API |
| Broker: IBKR adapter | 747 lines | ✅ Full Client Portal API |
| SWR Hooks | 13 hooks | ✅ Real hooks → real API routes |
| DB Schema (Drizzle) | 313 lines | ✅ 12 tables defined |
| DB Deployed | 12 tables | ✅ All exist in PostgreSQL |
| Auth | Login/Logout/Sessions | ✅ bcrypt + HTTP-only cookies |
| Background Jobs | 3 jobs | ✅ Reconciliation, watchlist, expiry |
| Risk Engine | Full | ✅ Heat, drawdown, concentration, circuit breakers |
| Order System | Full | ✅ State machine, WAL, bracket builder |
| Reconciliation | Full | ✅ Startup, periodic, EOD |
| PostgreSQL | Running | ✅ Podman container (5h uptime) |
| Redis | Running | ✅ Podman container (5h uptime) |
| node_modules | Installed | ✅ All 43 dependencies |
| Alpaca API Keys | .env.local | ✅ Set (paper trading) |
| Dev server built | .next/ | ✅ Has been built previously |

### Gaps

| # | Gap | Severity | Effort | Fix |
|---|-----|----------|--------|-----|
| W1 | **DATABASE_URL mismatch** | 🔴 BLOCKING | 1 min | `.env.local` says `swingrb`, DB is `alpharadar`. Fix the URL. |
| W2 | Container names stale | 🟡 Minor | 5 min | Running as `alpharadar-*`, compose.yml says `altoguarda-*`. Recreate or ignore (ports work). |
| W3 | No Drizzle migrations | 🟡 Reproducibility | 5 min | `npx drizzle-kit generate` |
| W4 | Orphaned mock files | 🟢 Cleanup | 2 min | Delete `web/src/mocks/` (zero imports anywhere) |
| W5 | E2E flow never tested | 🔴 UNKNOWN | 1-4 hr | Boot app, test login → account → proposal → order → fill → position |
| W6 | Instrumentation hook | 🟡 Polish | 10 min | Add `instrumentation.ts` to start background jobs on boot |
| W7 | Proposal creation form | 🟡 UX | Verify | Check if proposals page has a create form |

---

## Component Integration: Agent ↔ Web App

### Status: ❌ NOT CONNECTED

The Hermes agent's skills reference web app API endpoints. For the agent to
actually execute trades, the web app must be:

1. **Running** — `npm run dev` or deployed somewhere accessible
2. **Accessible from OpenShift** — agent must reach `ALTOGUARDA_API_URL`
3. **Authenticated** — agent must have `ALTOGUARDA_API_KEY` to call protected routes

| # | Gap | Severity | Fix |
|---|-----|----------|-----|
| I1 | Web app not deployed/accessible from OpenShift | 🔴 BLOCKING | Deploy web app OR expose local via tunnel |
| I2 | Agent env vars (`ALTOGUARDA_API_URL`, `ALTOGUARDA_API_KEY`) | 🔴 BLOCKING | Set in OpenShift config once web app has a URL |
| I3 | API key auth for agent-to-web-app calls | 🟡 Implement | Web app routes need to accept API key auth (not just session cookies) |
| I4 | MCP server registration | 🟡 Config | Agent's momentum-mcp and any custom MCP servers need URLs |

### Deployment Options for Web App

| Option | Pros | Cons |
|--------|------|------|
| **Deploy on OpenShift alongside agents** | Same cluster, low latency, secure | Need container image, DB access |
| **Deploy on Vercel/Railway** | Easy, free tier | Needs public Alpaca access, DB hosting |
| **Run locally + ngrok/cloudflare tunnel** | Fastest to test | Fragile, requires laptop on |
| **Run locally, agent calls localhost** | Impossible | Agent is on OpenShift, can't reach your laptop |

---

## Execution Plan — Priority Order

### Phase A: Get Web App Running Locally (30 min)

```
1. Fix .env.local DATABASE_URL                     [W1] 1 min
2. cd web && npm run dev                                 1 min
3. Open http://localhost:3456/login — test login         2 min
4. Verify Overview shows real Alpaca account data        5 min
5. Fix any runtime errors                               20 min
```

### Phase B: Get Portal Talking to Agent (15 min)

```
1. Configure portal .env.local with agent URLs     [P1] 5 min
2. cd portal && npm run dev                              1 min
3. Open http://localhost:3000 → chat with agent          5 min
4. Verify agent responds, uses skills                    5 min
```

### Phase C: Test Trade Lifecycle Locally (2 hr)

```
1. Create a proposal via web app UI                [W5] 15 min
2. Risk gate evaluates → approve                         5 min
3. Order submits to Alpaca paper → fills                 15 min
4. Position appears with live P&L                        10 min
5. Verify stop-loss order is active                      5 min
6. Test reconciliation detects changes                   15 min
7. Test alerts fire on events                            10 min
8. Fix whatever breaks along the way                     45 min
```

### Phase D: Connect Agent to Web App (1-2 hr)

```
1. Deploy web app (or expose via tunnel)           [I1]
2. Set ALTOGUARDA_API_URL + API_KEY in OpenShift   [I2]
3. Add API key auth middleware to web app routes    [I3]
4. Test: ask agent to check portfolio → calls API        15 min
5. Test: ask agent to draft trade plan → writes proposal 15 min
6. Test: cron job runs → fetches data from web API       15 min
```

### Phase E: Cleanup & Harden (1 hr)

```
1. Delete orphaned mock files                      [W4]
2. Generate Drizzle migration files                [W3]
3. Add instrumentation.ts for background jobs      [W6]
4. Negative path testing (per AGENTS.md rule #6)   [W5]
5. Recreate containers with correct names          [W2]
```

---

## Timeline

| Phase | Effort | Blocks |
|-------|--------|--------|
| A: Web app running | 30 min | Nothing |
| B: Portal ↔ Agent | 15 min | Nothing (parallel with A) |
| C: Trade lifecycle | 2 hr | Phase A |
| D: Agent ↔ Web app | 1-2 hr | Phase A + agent config access |
| E: Cleanup | 1 hr | All above |

**Total: 5-7 hours to fully functional paper mode.**

Phase A and B can run in parallel. Phase C is the critical path — that's
where runtime bugs will surface. Phase D is what makes the agent actually
useful (not just a chatbot, but a trading copilot with real execution).
