# Product Skills — Mode-Separated Layout

Skills are organized by **trading mode** so each Hermes agent instance
loads only the skills it needs. No mixing of paper and live concerns.

```
product-skills/
├── common/          # Both agents load these
├── paper/           # Paper agent ONLY
├── live/            # Live agent ONLY
├── dashboard/       # Web app (not loaded by trading agents)
└── README.md        # This file
```

## Agent Instance → Skill Mapping

| Hermes Instance | Loads | Count |
|----------------|-------|-------|
| **Paper agent** | `common/*` + `paper/*` | 30 + 5 = 35 skills |
| **Live agent** | `common/*` + `live/*` | 30 + 5 = 35 skills |
| **Web app** | `dashboard/*` | 16 skills |

### Common Skills (30) — both agents

Intelligence & analysis: `morning-briefing`, `assess-market-regime`,
`scan-market`, `evaluate-candidate`, `evaluate-setup`, `analyze-catalysts`,
`multi-perspective-analysis`

Planning: `risk-sizing`, `draft-trade-plan`

Safety gates: `validate-data`, `portfolio-risk-gate`

Execution: `execute-entry`, `execute-exit`, `handle-order-error`

Position management: `manage-position`, `watchlist-alerts`

Reconciliation: `reconcile-broker`

Emergency: `emergency-procedures`

Reviews: `end-of-day-review`, `trade-journal`, `trade-reflection`,
`explain-performance`, `weekly-review`, `monthly-review`,
`quarterly-strategy-review`

Continuous ops: `market-calendar`, `corporate-action-handler`, `audit-trail`

Agent behavior: `agent-conversation`, `configure-notifications`

Reference: `references/CONFIG.md`

### Paper-Only Skills (5)

| Skill | Why paper-only |
|-------|---------------|
| `approve-trade` | Chat-based approval, auto-approval allowed in bot mode |
| `onboard-account` | Alpaca paper account setup |
| `configure-strategy` | Relaxed change controls for experimentation |
| `backtest-strategy` | Pre-live historical validation |
| `demo-replay` | Historical replay for testing and demo |

### Live-Only Skills (5)

| Skill | Why live-only |
|-------|--------------|
| `approve-trade` | Ed25519 signing, authenticated identity, no auto-approval |
| `onboard-account` | Live broker (IBKR/Schwab) with credential isolation |
| `configure-strategy` | Locked, versioned, walk-forward required |
| `promote-to-live` | Paper → live gate checklist |
| `tax-tracking` | Real tax implications (wash sales, cost basis) |

### Dashboard Skills (14)

UI skills for the Next.js web app. Not loaded by either trading agent.
Mode-independent — the web app renders data from whichever mode is active.

`dashboard-analysis` is the Decision Brief for `/analysis`. `dashboard-audit` is the read-only hash-chain page at `/audit`. The other fourteen are listed in [runtime-agent-skills.md](../docs/02-architecture/runtime-agent-skills.md).

## Why This Split?

1. **No confusion** — paper agent never sees live approval rules; live agent
   never sees auto-approval.
2. **Independent instances** — each Hermes agent loads a flat list of skills
   from its mode folder + common.
3. **Safety** — live skills enforce stricter controls (Ed25519, locked config,
   execution gateway) that would be noise in paper mode.
4. **Execution skills are shared** — `execute-entry`/`execute-exit` call the
   `BrokerAdapter` interface, which is already mode-aware (paper URL vs live
   URL). The skill procedure is identical; the adapter handles the difference.

## Metadata Convention

Each skill's YAML frontmatter includes `mode:` in the `hermes` metadata:

```yaml
metadata:
  hermes:
    mode: PAPER   # or LIVE (common skills omit this field)
```

The Hermes agent runtime can use this field to verify it loaded the correct
skill set for its mode.
