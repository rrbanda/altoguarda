---
name: be-redis
description: >
  Change Altoguarda Redis usage. Use for the ioredis singleton and the
  quote display cache. REDIS_URL is required on first use. The trading
  gate, equity peak, regime, alert dedup, and freshness are PostgreSQL.
---

# Redis

`web/src/lib/redis.ts` exports a lazy `redis` proxy. Missing `REDIS_URL` throws on first command. Retry stops after 5 attempts. `maxRetriesPerRequest` is 3. Do not construct another `Redis` client in a route.

Redis is the short-lived quote display cache only.

| Key | Owner | Meaning |
|-----|--------|---------|
| `quote:{symbol}` | `quote-service.ts` | 5 seconds for one symbol, 3 seconds when filled from a batch. A cache miss or Redis error falls through to the broker. Approval and order submission do not read this key. |

Do not put the trading gate, equity peak, regime, alert dedup, reconciliation verdict, audit, or approvals in Redis. Those live in PostgreSQL. `isTradingAllowed` fails closed when the database read throws. A missing decision row is closed.

Do not add pub/sub. Events use in-process listeners and Postgres `NOTIFY`.
