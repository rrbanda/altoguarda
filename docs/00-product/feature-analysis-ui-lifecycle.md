# Analysis UI ← backend lifecycle

**Purpose:** UI must mirror the real run machine — not invent a dashboard layout first.

## Backend sequence (source of truth)

```
1. Idle
   GET /api/analysis/runs → history (OD-AN-03)

2. Trigger
   POST /api/analysis/trigger { symbol, setupType?, entry?, stop?, target? }
   → validate ticker (broker) → cooldown
   → createStream(symbol) + createAnalysisRun(RUNNING)
   → 202 { runId, status: RUNNING, symbol }

3. Live stream (same Hermes call; browser does not call Hermes)
   GET /api/analysis/stream?symbol=
   Events:
     analysis.waiting | analysis.started
     phase.active   { phase, tool, preview }
     phase.tool     { phase, tool, preview }
     phase.complete { phase }
     agent.thinking { text }
     agent.writing  { text, phase }
     agent.tool     { tool, preview }
     analysis.complete { runId, convictionRating, status, completedPhases, hasResultPayload }
     analysis.error    { message }

4. Terminal persist (updateAnalysisRun)
   COMPLETED — JSON + position-aware conviction (BUY, STRONG_BUY, HOLD, SELL, WAIT, etc.)
   REVIEW    — incomplete JSON / conviction REVIEW / INCOMPLETE (decision-gated)
   FAILED    — Hermes/timeout error
   CANCELLED — DELETE /api/analysis/trigger?symbol=

5. Optional human action (OD-AN-01 / OD-AN-05)
   POST /api/analysis/runs/:runId/draft-proposal
   → only BUY / STRONG_BUY; LIVE uses LIVE_CONVICTION_BLOCKED
```

Phases (order): `technical → fundamental → sentiment → news → debate → risk`

## UI modes (1:1 with backend)

| Mode | When | What to show |
|------|------|--------------|
| **IdleEmpty** | no runs, not running | One centered composition; ticker primary (no archive) |
| **IdleHistory** | runs exist, none running | Slim archive chips + Decision Brief of selected run |
| **Live** | trigger RUNNING / activeRuns | Calm phase progress + one ticker line; Stop → DELETE; no persona stations |
| **Complete** | analysis.complete + COMPLETED/REVIEW | Verdict-first brief; evidence tabs default to first filled phase; Draft Plan if BUYISH |
| **Failed** | analysis.error / FAILED / CANCELLED | Calm error + Retry; show any completedPhases |

## Handoffs the UI must not break

- Discover → `/analysis?symbol=&auto=1&entry=&stop=&target=&setup=` → one POST trigger
- On `analysis.complete`: `mutate()` runs list, select `runId`, leave Live mode (do not ask user to “refresh”)
- History survives reload via `GET /api/analysis/runs`
