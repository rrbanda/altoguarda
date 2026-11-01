---
name: onboard-account-live
description: >
  LIVE MODE account onboarding — connects a live brokerage account (IBKR or
  Schwab) for real-money trading. Requires verified paper-mode performance
  history and explicit promote-to-live gate approval before onboarding.
  Enforces hard environment separation between paper and live.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Onboarding, Account, Setup, Live, Broker, Security]
    related_skills: [promote-to-live, configure-strategy, reconcile-broker, approve-trade-live]
    mode: LIVE
---

# Onboard Account — LIVE MODE

**This skill is loaded ONLY by the live trading agent. For paper account
setup (Alpaca), see `paper/onboard-account`.**

**Per AGENTS.md rule #3: "LIVE mode is privileged. Default to
PAPER/DISABLED in every environment."**

## Pre-requisites (hard gates)

Before onboarding a live account, the following MUST be verified:

1. **promote-to-live gate passed** — paper-mode performance meets thresholds.
2. **Separate environment** — live agent runs in an isolated deployment.
3. **No shared credentials** — live and paper broker credentials are NEVER
   in the same environment or config file.
4. **Ed25519 key provisioned** — for the deterministic execution gateway.

## Step 1 — Broker Selection (Live)

| Broker | Status | Notes |
|--------|--------|-------|
| **IBKR** (Interactive Brokers) | Supported (V2+) | Client Portal Gateway, ConID-based |
| **Schwab** (Charles Schwab) | Planned (V3+) | OAuth 2.0 PKCE |
| ~~Alpaca~~ | Not for live | Live Alpaca support is not planned |

## Step 2 — IBKR Live Setup

Environment variables (NEVER committed to repo):

```bash
IBKR_GATEWAY_URL=https://localhost:5000    # Client Portal Gateway
IBKR_ACCOUNT_ID=<live-account-id>          # DU prefix = paper, U prefix = live
TRADING_MODE=LIVE                          # Explicit live declaration
EXECUTION_GATEWAY_ENABLED=true             # Deterministic gateway required
ED25519_PUBLIC_KEY=<base64-encoded-key>    # For approval signing
```

**Verification:**
- `IBKR_ACCOUNT_ID` starts with `U` (live), NOT `DU` (paper).
- `TRADING_MODE=LIVE` is explicitly set.
- `EXECUTION_GATEWAY_ENABLED=true` — gateway is mandatory for live.
- The Client Portal Gateway is running and authenticated with the live account.

## Step 3 — Isolation Check

```
  ✅ Paper agent cannot reach live broker credentials
  ✅ Live agent cannot use paper broker credentials
  ✅ Database isolation: live trades in separate schema/table partition
  ✅ Redis isolation: live keys use `live:` prefix
  ✅ Log separation: live logs tagged with mode=LIVE
```

## Step 4 — Smoke Test (read-only)

Call the web app **read-only** endpoints to verify connectivity:

1. Account (`/api/portfolio/account`) → verify account type matches, returns `LIVE` mode
2. Positions (`/api/portfolio/positions`) → returns live positions (may be empty)
3. Orders (`/api/orders?status=open`) → returns live orders (may be empty)

**DO NOT submit any orders during onboarding smoke test.**

## Step 5 — Reconciliation Baseline

After successful smoke test:
- Record initial equity, positions, and open orders as baseline.
- Start reconciliation service (60-second interval).
- First reconciliation must pass clean (zero mismatches) before any trading.

## Security

- Live broker credentials are provided via environment variables or secret
  manager — NEVER via chat, UI, or commit.
- The agent does not store or log credentials.
- The execution gateway is the only component with live order submission
  capability.
- All live account operations are logged in the audit trail with
  `mode=LIVE` tag.
