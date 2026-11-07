---
name: be-postgres
description: >
  Change Altoguarda PostgreSQL access. Use for Drizzle schema, the lazy db
  proxy, and migrations. DATABASE_URL is required at query time, not at build.
---

# PostgreSQL

`web/src/lib/db.ts` exports a lazy `db` proxy. The `pg` pool is created on first query, `max: 10`, idle 30s, connect timeout 5s. Missing `DATABASE_URL` throws at first use so `next build` can prerender without a database. Do not call `db` at module scope.

Schema is `web/src/db/schema.ts`. Drizzle config is `web/drizzle.config.ts` and reads `DATABASE_URL`.

Auth.js does not use this proxy. It builds a separate pool in `be-auth`. Do not point the Auth.js adapter at `db`.

## Rules

1. Add columns in the schema and a migration. Do not alter tables from a route handler.
2. Money and prices that are already `numeric` strings in the schema stay strings until a service parses them. Do not mix number and string in one insert.
3. Order mode stored on a row is the server `TRADING_MODE` at submit time. Do not write the browser flag.
4. The `approvals.signature` column is reserved for Ed25519. Nothing writes it today. Do not pretend a signature was verified.
5. No production account ids, emails, or hashes in seed data committed to the repo.

Domain services that own tables: proposals and approvals (`be-proposals`), orders and the WAL (`be-orders`), discover candidates (`be-discover`), analysis runs (`be-analysis`), audit events (`be-audit`), reflections (`be-settlement`).
