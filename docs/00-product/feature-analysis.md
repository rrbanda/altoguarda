# Feature Spec: Analysis — Multi-Perspective Trade Evaluation

**Status:** DRAFT  
**Date:** 2026-11-02  
**PRD ID:** AR-F03 (Strategy Evaluation), AR-F05 (Opportunity Ranking)  
**Related:** AR-F02 (Discovery), AR-F06 (Trade Proposal), AR-F07 (Risk Gateway)  
**Skills:** `multi-perspective-analysis`, `evaluate-setup`, `risk-sizing`, `draft-trade-plan`  
**Decision Refs:** DEC-05 (Strategy: SEPA/VCP), DEC-06 (Risk Caps)

---

## 1. Purpose

Analysis is the **deep-dive evaluation gate** for every trade candidate. It answers
the swing trader's question: *"Should I actually trade this, and with what conviction?"*

Where Discovery is a wide net (score 23 stocks quickly), Analysis is a microscope —
a single stock goes through a structured 6-phase pipeline modeled on the
[TradingAgents](https://arxiv.org/abs/2412.20138) multi-persona architecture:
four independent analyst perspectives, an adversarial bull/bear debate, a 3-way
risk panel, and a final 5-tier conviction rating.

Nothing downstream (proposals, position sizing, order submission) happens without
Analysis producing a conviction-rated result first.

---

## 2. User Workflow by Mode

### 2.1 Paper Mode (Current Phase)

| Time | Action | What Analysis Does |
|------|--------|---------------------|
| **From Discovery** | User clicks "Deep Analyze" on a scored candidate | Triggers analysis with pre-filled setup type, entry/stop/target |
| **Manual** | User types a ticker in the command bar | Triggers analysis for any valid symbol (broker-validated) |
| **Live streaming** | User watches the AI committee deliberate | LiveAnalysisPanel shows persona avatars, tool calls, phase progress in real time |
| **Review** | User clicks pipeline phases | Reads each analyst report, debate arguments, risk verdicts |
| **Decision** | Conviction rating appears | STRONG_BUY/BUY → "Draft Trade Plan" action available |
| **Action** | User clicks "Draft Plan" | Navigates to chat with pre-filled prompt → proposal created |

### 2.2 Live Mode (Future Phase)

Same workflow with stricter gates:
- Conviction HOLD/UNDERWEIGHT/SELL → no "Draft Plan" action (display-only)
- Risk panel must show ≥2/3 PROCEED for the "Draft Plan" button to be active
- Stale analysis (>4 hours old during market hours) shows ⚠️ and blocks action
- Position concentration check: warn if portfolio sector exposure >20%

---

## 3. Data Architecture

### 3.1 Data Sources

| Source | Data Type | Used By Phase |
|--------|-----------|---------------|
| **momentum-mcp** `get_historical_data` | 120 daily bars | Phase 1 — Technical |
| **momentum-mcp** `analyze_technicals` | Technical indicators (daily) | Phase 1 — Technical |
| **momentum-mcp** `detect_patterns` | Chart pattern detection | Phase 1 — Technical |
| **momentum-mcp** `get_stock_fundamentals` | Earnings, revenue, margins, valuation | Phase 1 — Fundamental |
| **momentum-mcp** `scan_earnings_radar` | Upcoming earnings proximity | Phase 1 — Fundamental |
| **momentum-mcp** `fetch_ticker_news` | Recent news for symbol | Phase 1 — Sentiment & News |
| **momentum-mcp** `detect_macro_regime` | Market environment context | Phase 1 — Sentiment |
| **momentum-mcp** `get_market_summary` | Overall market context | Phase 1 — News |
| **Broker API** | `getInstrument` (ticker validation) | Pre-check |
| **Dashboard API** | `/api/portfolio/account`, `/api/portfolio/positions` | Phase 0 — Portfolio context |
| **Dashboard API** | `/api/reflections/context?symbol=X` | Phase 0 — Past lessons (learning loop) |

### 3.2 Data Flow

```
  User types ticker / clicks "Deep Analyze" from Discovery
      │
      ▼
┌──────────────────────────────────────────────────────────┐
│           POST /api/analysis/trigger                      │
│                                                          │
│  1. Validate ticker against broker (getInstrument)       │
│  2. Check cooldown (2 min per symbol)                    │
│  3. Fetch past lessons from /api/reflections/context     │
│  4. Create in-memory run record + event stream           │
│  5. Fire-and-forget: stream from Hermes                  │
│  6. Return 202 { runId, symbol, status: RUNNING }        │
└──────────────┬───────────────────────────────────────────┘
               │ (background — streaming from Hermes)
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│          triggerAgentAnalysis (background)                │
│                                                          │
│  • Sends multi-perspective-analysis prompt to Hermes     │
│  • Hermes calls MCP tools for each analyst phase         │
│  • SSE chunks parsed → classified into pipeline phases   │
│  • Tool events → pushEvent(symbol, phase.active/tool)    │
│  • Text content → infer phase, push writing events       │
│  • Reasoning → push thinking events                      │
│  • Finish → push analysis.complete                       │
│  • Hermes POSTs proposal to /api/proposals when done     │
└──────────────┬───────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│     GET /api/analysis/stream?symbol=AAPL (SSE)           │
│                                                          │
│  • Browser connects via EventSource                      │
│  • Replays buffered events (late join support)           │
│  • Relays new events from shared event bus               │
│  • Auto-closes on analysis.complete or analysis.error    │
│  • Safety timeout: 5 minutes                             │
└──────────────┬───────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│     useAnalysisStream hook (browser)                     │
│                                                          │
│  • useReducer state machine                              │
│  • Tracks 6 phase states: pending → active → complete    │
│  • Records tool calls per phase with durations           │
│  • Maintains thinking/writing text for display           │
│  • Elapsed time ticker                                   │
└──────────────────────────────────────────────────────────┘
```

### 3.3 Event Bus Architecture

The analysis streaming uses the same shared-memory `globalThis` event bus
pattern as Discovery scanning:

```
triggerAgentAnalysis() ──pushEvent()──→ globalThis.__analysisStreams[symbol]
                                               │
GET /api/analysis/stream ──subscribe()─────────┘
                                               │
useAnalysisStream() ←── EventSource ───────────┘
```

Events are buffered in memory. Late-joining clients receive replayed history.

---

## 4. Analysis Pipeline (6 Phases)

The complete pipeline is defined in `product-skills/common/multi-perspective-analysis/SKILL.md`
(530 lines). Summary:

### Phase 0 — Resolve Context (Pre-analysis)
- **Instrument Identity**: Company name, sector, industry, exchange, market cap
- **Portfolio Context**: Current equity, cash, open positions, sector exposure
- **Past Lessons**: Recalled reflections from the learning loop (TradingAgents memory step)

### Phase 1 — Four Analyst Reports (Sequential Personas)

| Persona | Icon | Color | MCP Tools | Output |
|---------|------|-------|-----------|--------|
| **Technical Analyst** | 📊 BarChart3 | Blue | `get_historical_data`, `analyze_technicals`, `detect_patterns` | Trend, MA alignment, volume, RS — score 0-10 |
| **Fundamental Analyst** | 💰 DollarSign | Emerald | `get_stock_fundamentals`, `scan_earnings_radar` | Valuation, growth, debt, insider activity — score 0-10 |
| **Sentiment Analyst** | 💬 MessageCircle | Violet | `fetch_ticker_news`, `detect_macro_regime` | Options flow, short interest, analyst ratings — score 0-10 |
| **News Analyst** | 📰 Newspaper | Amber | `fetch_ticker_news`, `get_market_summary` | Catalysts, SEC filings, sector trends — score 0-10 |

Each persona runs independently with dedicated tools. Persona bleed is explicitly
prevented by re-stating the persona identity at the start of each phase.

### Phase 2 — Bull/Bear Adversarial Debate (2 Rounds)

```
Bull (Round 1):  Build strongest case FOR the trade (citing analyst evidence)
Bear (Round 1):  Counter each Bull point with specific refutation
Bull (Round 2):  NEW evidence/reasoning responding to Bear's counters
Bear (Round 2):  Final strongest risk the Bull is ignoring
```

### Phase 3 — Research Synthesis
- Research Manager weighs both sides
- Produces: Buy / Overweight / Hold / Underweight / Sell
- If Hold/Underweight/Sell → STOP (no trade plan)
- If Buy/Overweight → proceed to Phase 4

### Phase 4 — 3-Way Risk Debate (2 Rounds)

| Persona | Role | Focus |
|---------|------|-------|
| **Aggressive** | Champion opportunity | Upside potential, why caution = missed opportunity |
| **Conservative** | Protect capital | Stop adequacy, concentration risk, worst case |
| **Neutral** | Weigh objectively | Expected value, who has the stronger case |

Consensus logic:
- 3 PROCEED → Strong consensus (HIGH confidence)
- 2 PROCEED + 1 REDUCE_SIZE → Proceed with reduced size (MEDIUM)
- 2 PROCEED + 1 PASS → Marginal proceed (MEDIUM)
- ≤1 PROCEED or ≥2 PASS → STOP (no trade plan)

### Phase 5 — Final Decision (5-Tier Conviction)

| Rating | Criteria |
|--------|----------|
| STRONG_BUY | All analysts positive, bull case dominant, 3/3 PROCEED, strong catalysts |
| BUY | Bull case stronger, 2-3/3 PROCEED, favorable R:R |
| HOLD | Genuinely balanced evidence (conflict alone ≠ Hold) |
| UNDERWEIGHT | Bear case has merit, ≤1/3 PROCEED, reduced size only |
| SELL | Bear case dominant, avoid entry or exit existing |

### Phase 6 — Assemble Output & Persist
- Packages all analysis into proposal API format
- POSTs to `/api/proposals` with full enrichment fields
- Creates alert for BUY/STRONG_BUY outcomes

---

## 5. Page States & UI

### 5.1 Page Layout

```
┌──────────────────────────────────────────────────────────────┐
│ Analysis                                                      │
│ Your AI investment committee                                  │
├──────────────────────┬───────────────────────────────────────┤
│                      │                                        │
│  [Enter ticker...]   │  ┌─ Verdict Hero ───────────────────┐ │
│  ─────────────────── │  │ BUY    AAPL                      │ │
│                      │  │ Apple Inc · Technology             │ │
│  ┌─ AAPL ─ Buy ────┐│  │ "Bull case prevails after 2..."   │ │
│  │  7/7  ●●●●●●●  ││  │ Entry $340  Stop $325  Target $380│ │
│  └─────────────────┘│  └───────────────────────────────────┘ │
│  ┌─ NVDA ─ Strong ──┐│                                        │
│  │  7/7  ●●●●●●●  ││  ┌─ Pipeline Journey ────────────────┐ │
│  └─────────────────┘│  │ ◉──◉──◉──◉──◉──◉──○  6/7         │ │
│  ┌─ MSFT ─ Hold ────┐│  │ Tech Fun Sent News Deb Risk Less  │ │
│  │  5/7  ●●●●●○○  ││  └───────────────────────────────────┘ │
│  └─────────────────┘│                                        │
│                      │  ┌─ Phase Detail (click to view) ────┐ │
│  Recent: TSLA AMD   │  │ Technical Analyst                   │ │
│                      │  │ Score: 8/10                         │ │
│                      │  │ Summary: "VCP with 3 contractions" │ │
│                      │  │ Signals: [bullish] [bullish] [bear]│ │
│                      │  └───────────────────────────────────┘ │
└──────────────────────┴───────────────────────────────────────┘
```

### 5.2 Page States

| State | Condition | What Shows |
|-------|-----------|------------|
| **Empty** | No proposals exist | Educational empty state explaining the 7-phase pipeline |
| **List + Detail** | Proposals exist, one selected | Left: scrollable list. Right: VerdictHero + PipelineJourney + PhaseDetail |
| **Live Analysis** | `runningSymbol` is set | Left: list with pulsing command bar. Right: LiveAnalysisPanel with streaming |
| **No Analysis Data** | Selected proposal has no analyst reports | "Run Analysis" CTA button |
| **Loading** | Initial fetch | Skeleton placeholders |

### 5.3 Live Analysis Panel

When analysis is streaming, the right panel shows a rich real-time experience:

```
┌─ Live Analysis Panel ──────────────────────────────────────┐
│ ⟳ Analyzing AAPL                              2m 34s  LIVE│
│ Streaming live from your AI investment committee           │
│ ████████████████░░░░░░░░░░░  4/6 phases                   │
│                                                            │
│ ┌───────┐ ┌───────┐ ┌───────┐ ┌───────┐ ┌───────┐ ┌─────┐│
│ │ Tech  │ │  Fun  │ │ Sent  │ │ News  │ │ Deb   │ │Risk ││
│ │  ✓    │ │  ✓    │ │  ✓    │ │  ✓    │ │ ⟳    │ │  ○  ││
│ │ 23s   │ │ 18s   │ │ 15s   │ │ 12s   │ │       │ │     ││
│ └───────┘ └───────┘ └───────┘ └───────┘ └───────┘ └─────┘│
│                                                            │
│ ┌─ Bull/Bear Debate ────────────────────────────────────┐  │
│ │ ⚖️  Bull/Bear Debate                                  │  │
│ │ Building adversarial arguments...                      │  │
│ │ ✓ tool_search — Searching tools                        │  │
│ │ ⟳ mcp__momentum_mcp__get_tv_analysis                  │  │
│ └────────────────────────────────────────────────────────┘  │
│                                                            │
│ 🧠 "The bull case centers on the VCP pattern showing..."   │
└────────────────────────────────────────────────────────────┘
```

Features:
- **Persona Avatars**: Custom SVG silhouettes for each analyst (Technical has glasses + chart, Fundamental has suit + dollar sign, Sentiment has headphones + pulse, News has microphone + ticker, Debate has two figures + speech bubbles, Risk has three judges + gavel)
- **Avatar states**: `pending` (25% opacity), `active` (animated), `complete` (green checkmark)
- **Tool call log**: Shows last 5 tool calls with running/complete status and duration
- **Thinking bubble**: Brain icon + italic text (auto-clears after 3s)
- **Writing bubble**: Sparkles icon + truncated text
- **Error state**: Red alert with message
- **Stop button**: Cancel analysis mid-stream

### 5.4 Completed Analysis Detail

**Verdict Hero**: Gradient background themed to conviction rating, showing symbol, company, trade levels (entry/stop/target/R:R), confidence, time horizon, Research Manager quote.

**Pipeline Journey**: Interactive horizontal stepper with 7 nodes. Completed phases are colored and clickable. Active phase pulses. Connectors show gradient progress between completed phases.

**Phase Detail Panels** (one at a time, below the stepper):
- **Analyst Reports**: Persona header + summary + signal chips (bullish/bearish/neutral)
- **Debate**: Side-by-side Bull Case (green) / Bear Case (red) + Research Manager Synthesis (violet)
- **Risk**: 3-column grid with Aggressive/Conservative/Neutral cards, each showing recommendation + reasoning + confidence. Consensus summary below.
- **Past Lessons**: Cards showing recalled trades with symbol, setup type, R-multiple, thesis outcome, lesson text

### 5.5 Conviction Theming

| Rating | Background | Text | Glow |
|--------|-----------|------|------|
| STRONG_BUY | emerald-500/10 | emerald-500 | 30px emerald glow |
| BUY | emerald-400/10 | emerald-400 | 24px emerald glow |
| HOLD | amber-500/10 | amber-400 | 24px amber glow |
| UNDERWEIGHT | orange-500/10 | orange-400 | 24px orange glow |
| SELL | red-500/10 | red-500 | 30px red glow |

---

## 6. API Routes

### 6.1 POST /api/analysis/trigger

Triggers a new analysis for a symbol.

**Request:**
```json
{
  "symbol": "AAPL",
  "setupType": "VCP",           // optional — from Discovery
  "entryPrice": 340.00,         // optional
  "stopPrice": 325.00,          // optional
  "targetPrice": 380.00         // optional
}
```

**Response (202):**
```json
{
  "runId": "ar_1730000000_abc123",
  "status": "RUNNING",
  "symbol": "AAPL",
  "message": "Analysis triggered for AAPL. The AI committee is deliberating."
}
```

**Error responses:**
- `400`: Invalid or missing symbol
- `404`: Ticker not found (broker validation failed)
- `409`: Analysis already in progress for this symbol (2-min cooldown)
- `422`: Stock is halted
- `503`: Agent not configured (missing HERMES_API_URL/KEY)

### 6.2 GET /api/analysis/stream?symbol=AAPL

SSE stream relaying analysis events from the shared event bus.

**Events emitted:**
| Event | Data | When |
|-------|------|------|
| `analysis.started` | `{ symbol, timestamp }` | Analysis begins |
| `analysis.waiting` | `{ symbol, message }` | Stream connected before trigger |
| `phase.active` | `{ phase, tool, preview }` | New phase begins |
| `phase.tool` | `{ phase, tool, preview }` | Tool call within active phase |
| `phase.complete` | `{ phase }` | Phase finished |
| `agent.thinking` | `{ text }` | Reasoning content from agent |
| `agent.writing` | `{ text, phase }` | Text content from agent |
| `agent.tool` | `{ tool, preview }` | Unclassified tool event |
| `analysis.complete` | `{ completedPhases, finishReason }` | All done |
| `analysis.error` | `{ message }` | Error or timeout |

**Behaviors:**
- Late-joining clients receive replayed buffered events
- Auto-closes on `analysis.complete` or `analysis.error`
- Safety timeout: 5 minutes
- Polls for stream creation if client connects before trigger completes

### 6.3 GET /api/analysis/trigger

Polls active analysis runs.

**Response:**
```json
{
  "runs": [
    { "runId": "ar_...", "symbol": "AAPL", "status": "RUNNING", "startedAt": "..." }
  ]
}
```

### 6.4 DELETE /api/analysis/trigger?symbol=AAPL

Cancels a running analysis via AbortController.

---

## 7. UI Components

| Component | File | Purpose |
|-----------|------|---------|
| `AnalysisPage` | `analysis/page.tsx` | Main page — master/detail layout |
| `AnalysisCommandBar` | `analysis/page.tsx` | Ticker input with autocomplete, recent chips, stop button |
| `AnalysisListItem` | `analysis/page.tsx` | Left-panel card — symbol, conviction badge, pipeline dots |
| `VerdictHero` | `analysis/page.tsx` | Top-right — conviction-themed header with trade levels |
| `PipelineJourney` | `analysis/page.tsx` | Interactive 7-node horizontal stepper |
| `PhaseDetail` | `analysis/page.tsx` | Renders active phase content (analyst/debate/risk/lessons) |
| `LiveAnalysisPanel` | `analysis/page.tsx` | Real-time streaming view with persona avatars |
| `PersonaAvatar` | `analysis/page.tsx` | Custom SVG silhouettes per analyst persona |
| `AnalysisEmptyState` | `analysis/page.tsx` | Educational pipeline walkthrough |

### 7.1 Hooks

| Hook | File | Purpose |
|------|------|---------|
| `useAnalysisStream` | `use-analysis-stream.ts` | EventSource + useReducer state machine for 6 live phases |
| `useTriggerAnalysis` | `use-analysis.ts` | SWR mutation for POST /api/analysis/trigger |
| `useCancelAnalysis` | `use-analysis.ts` | SWR mutation for DELETE /api/analysis/trigger |
| `useAnalysisRuns` | `use-analysis.ts` | SWR polling for active runs (3s interval) |

### 7.2 Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `/` | Focus search bar |
| `↑↓` | Navigate analysis list |
| `Tab` | Cycle through pipeline phases |
| `Esc` | Deselect active phase |

---

## 8. Integration Points

### 8.1 Discovery → Analysis

When a user clicks "Deep Analyze" or "Run Deep Analysis" on a Discovery
candidate, it navigates to `/analysis?symbol=AAPL` which auto-triggers
analysis with pre-filled setup context (entry/stop/target from the scan).

### 8.2 Analysis → Proposals

The Hermes agent, upon completing the analysis, POSTs the full result
(all analyst reports, debate, risk assessment, conviction rating) to
`POST /api/proposals`. This creates a proposal record in the database
with all enrichment fields populated.

### 8.3 Analysis → Chat ("Draft Plan")

The "Draft Plan" action navigates to `/chat` with a pre-filled prompt:
`"Draft a trade plan for {SYMBOL} based on the analysis"`. The agent
runs `evaluate-setup` + `draft-trade-plan` skills.

### 8.4 Learning Loop (Past Context Injection)

Before each analysis, the trigger route fetches past reflections from
`/api/reflections/context?symbol=X`. These lessons from settled trades
are injected into the Hermes prompt, enabling the AI to learn from
past mistakes and successes — the TradingAgents "memory step" pattern.

---

## 9. Safety Constraints

Per AGENTS.md and project rules:

1. **Analysis does NOT submit orders.** The skill produces a conviction rating
   and trade parameters. Actual order submission requires a separate proposal
   approval step.
2. **No broker credentials in the agent.** The agent calls MCP tools (data only)
   and POSTs results to the dashboard API. It never touches order submission.
3. **Fail-closed on stale data.** If MCP tools return errors, the agent continues
   with remaining data but notes the gap. Missing data degrades the score, not
   the safety.
4. **Cooldown enforced.** 2-minute cooldown per symbol prevents API abuse.
5. **Ticker validation.** Every symbol is validated against the broker before
   the expensive analysis begins. Invalid/halted tickers are rejected immediately.
6. **Timeout protection.** 5-minute safety timeout on the SSE stream. 5-minute
   timeout on the Hermes call via AbortController.

---

## 10. Implementation Status

### 10.1 Built (✅)

| Component | Status | Notes |
|-----------|--------|-------|
| `POST /api/analysis/trigger` | ✅ | Fire-and-forget with streaming Hermes call |
| `GET /api/analysis/stream` | ✅ | SSE relay with replay + late-join support |
| `DELETE /api/analysis/trigger` | ✅ | AbortController cancel |
| `useAnalysisStream` hook | ✅ | useReducer state machine, 6 phases |
| `LiveAnalysisPanel` | ✅ | Persona avatars, tool calls, thinking/writing bubbles |
| `VerdictHero` | ✅ | Conviction-themed with trade levels |
| `PipelineJourney` | ✅ | Interactive stepper with gradient connectors |
| Phase detail panels (all 7) | ✅ | Technical, Fundamental, Sentiment, News, Debate, Risk, Lessons |
| `PersonaAvatar` SVGs | ✅ | 6 unique silhouettes with idle/active/complete states |
| Command bar with autocomplete | ✅ | Ticker input, recent chips, suggestions |
| Delete support | ✅ | Confirm dialog, removes proposal |
| Keyboard navigation | ✅ | /, ↑↓, Tab, Esc |
| Past lessons injection | ✅ | Learning loop context fetched and passed to Hermes |
| Ticker validation | ✅ | Broker getInstrument check before analysis |

### 10.2 Not Yet Built

| Component | Priority | Notes |
|-----------|----------|-------|
| Pre-market cron auto-analysis | P2 | Auto-trigger for Discovery candidates scoring ≥80 |
| Analysis history / versioning | P3 | Compare re-runs on the same symbol |
| Chart visualization in Phase 1 | P2 | Render `generate_chart` output inline |
| SEPA checklist rendering | P2 | Visual checklist for VCP/SEPA criteria |
| Stale-data warnings | P1 | Show ⚠️ if analysis is >4h old during market hours |
| Live mode conviction gates | P1 | Block "Draft Plan" for HOLD/UNDERWEIGHT/SELL in LIVE mode |
