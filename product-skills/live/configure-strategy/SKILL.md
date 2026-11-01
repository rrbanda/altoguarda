---
name: configure-strategy-live
description: >
  LIVE MODE strategy configuration — locked, versioned, and auditable.
  Strategy parameters CANNOT be changed without explicit human review.
  All changes require a new version snapshot with rollback capability.
  Backtested walk-forward validation required before applying any
  parameter change to live.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Strategy, Configuration, Live, Risk, Parameters]
    related_skills: [risk-sizing, portfolio-risk-gate, quarterly-strategy-review, promote-to-live]
    mode: LIVE
---

# Configure Strategy — LIVE MODE

**This skill is loaded ONLY by the live trading agent. For paper strategy
configuration, see `paper/configure-strategy`.**

## Critical Differences from Paper Mode

| Aspect | Paper Mode | Live Mode |
|--------|-----------|-----------|
| Change frequency | Anytime | Quarterly review only |
| Approval | Self-service | Human review + sign-off |
| Rollback | Instant | Instant (versioned snapshots) |
| Walk-forward | Not required | **Required** before apply |
| Parameter bounds | Relaxed for testing | Strict per CONFIG.md |
| Version history | Optional | **Mandatory** |

## Strategy Change Procedure (Live)

1. **Propose change** in quarterly-strategy-review or as a one-off request.
2. **Document rationale** — what changed, why, expected impact.
3. **Run walk-forward validation** on recent 6-month data with new params.
4. **Compare results** against current live parameters.
5. **Human approves** the parameter change (not the agent).
6. **Create new version snapshot** with timestamp and hash.
7. **Apply to live** — config reader picks up new version.
8. **Monitor first 5 trades** under new parameters.
9. **Rollback option** — revert to previous version if degradation detected.

## Locked Parameters (cannot be changed at runtime)

The following parameters are LOCKED in live mode and require a deployment
change (not runtime config update):

- `TRADING_MODE` — always `LIVE`
- `EXECUTION_GATEWAY_ENABLED` — always `true`
- `MAX_RISK_PCT` — hard cap, only changeable via reviewed deployment
- `DRAWDOWN_HARD_STOP_PCT` — hard cap
- `MAX_POSITIONS_ABSOLUTE` — hard cap

## Version Snapshot Format

```json
{
  "version": "2026-11-01T00:00:00Z",
  "hash": "sha256:<hash-of-config>",
  "approved_by": "<human-identity>",
  "applied_at": "2026-11-01T09:30:00Z",
  "previous_version": "2026-10-01T00:00:00Z",
  "parameters": { ... }
}
```

## Audit Trail

Every config change in live mode generates an audit event:

```json
{
  "type": "CONFIG_CHANGE",
  "mode": "LIVE",
  "version": "<new-version>",
  "previous_version": "<old-version>",
  "changed_by": "<identity>",
  "changes": [
    { "param": "RISK_PCT_RISK_ON", "old": 0.0075, "new": 0.0080 }
  ]
}
```

## Verification

- Every live parameter change has an audit trail entry.
- Walk-forward validation was run before applying changes.
- Version snapshots are retained indefinitely.
- No runtime config changes to locked parameters.
- Rollback to previous version was tested as part of deployment.
