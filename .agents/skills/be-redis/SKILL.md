---
name: be-redis
description: >
  Change Altoguarda Redis usage. Use for the ioredis singleton, the trading
  gate keys, regime cache, alert dedup, and freshness. REDIS_URL is required
  on first use.
---

# Redis

`web/src/lib/redis.ts` exports a lazy `redis` proxy. Missing `REDIS_URL` throws on first command. Retry stops after 5 attempts. `maxRetriesPerRequest` is 3. Do not construct another `Redis` client in a route.

## Keys this code owns

| Key | Owner | Meaning |
|-----|--------|---------|
| `trading:gate`, `trading:gate_reason` | `trading-gate.ts` | `CLOSED` blocks the kill-switch path. Missing key is not closed. |
| `quote:{symbol}` | `quote-service.ts` | 5 seconds for one symbol, 3 seconds when filled from a batch. A cache miss or Redis error falls through to the broker. |
| `alert:dedup:{category}:{title}:{symbol}` | `alert-service.ts` | 300 seconds. A Redis error does not block the insert. |
| `freshness:` and `cron:` | `health-service.ts` | Last data time and last cron result. |
| `regime:current` | `regime-classifier.ts` | TTL `REGIME_CACHE_TTL_S`, default 300 seconds. |

Read a service before adding a key. Use a prefix and a TTL. Do not store order payloads, API keys, or full account numbers in Redis.

The trading-gate comment says to check the gate before submission. `isTradingAllowed` is used by the kill-switch route. `createProposal` does not call it today. Do not document the gate as if every write path already checks it. If you add a check, add it in the service that submits, and fail closed when Redis itself errors (`isTradingAllowed` returns not allowed when the read throws).

Pub/sub is mentioned in the file comment. Confirm a subscriber exists before publishing a new channel.
