---
name: be-auth
description: >
  Change Altoguarda API authentication. Use for requireAuth, the passphrase
  cookie, GitHub OAuth via Auth.js, or the agent API key. Three methods are
  checked in that order.
---

# Auth integration

`web/src/lib/api/auth-guard.ts` is the only gate for API routes. `requireAuth` checks, in order:

1. `AGENT_API_KEY` via `x-api-key` or `Authorization: Bearer`, compared with `timingSafeEqual`. Matching keys return `authMethod: "api-key"` and `sessionId: "agent-api-key"`. If `AGENT_API_KEY` is unset, this path is skipped.
2. Auth.js session from `auth()` in `web/src/lib/auth-config.ts`. `authMethod: "oauth"`.
3. Cookie `altoguarda_session` looked up in the `sessions` table. `authMethod: "session"`.

A failure returns the NextResponse from the guard. Do not invent a fourth header.

## GitHub OAuth

`auth-config.ts` uses NextAuth v5, the GitHub provider, and a Drizzle adapter on its own pool (`max: 3`), not the `db` proxy. The adapter needs a real database object. Env: `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `ALLOWED_GITHUB_LOGIN`, `DATABASE_URL`. The handler is `web/src/app/api/auth/[...nextauth]/route.ts`. If the GitHub env pair is missing, the login page tells the user to use the passphrase.

## Passphrase

`web/src/lib/auth.ts` compares the passphrase to `AUTH_PASSPHRASE_HASH` with bcrypt. A dev hash is hardcoded when the env var is unset. Do not add another default hash. Login sets the legacy cookie. Logout clears it. Cookie `secure` follows `NODE_ENV === "production"`.

## Agent key and auto-approve

`authMethod === "api-key"` plus body `approvedBy: "bot-mode-auto"` is the paper bot path in the approve route. It is allowed only when `TRADING_MODE` is `PAPER` and `PAPER_AUTO_APPROVE` is `true`. Live always returns 403. Do not extend the API key to skip the risk gate or the write-ahead log.

## Routes that do not call `requireAuth`

Login, logout, and `auth/[...nextauth]` are the login surface. These also skip `requireAuth` today: `GET /api/health`, `GET /api/health/broker`, `POST /api/chat`, `GET/POST` under `/api/threads`, and `GET /api/agent-status`. `GET /api/quotes/stream` uses `getSession` and returns 401 when that is null. Do not add auth to those routes as a side effect of another task. A new route still calls `requireAuth`.

## Rules

Do not log the key, the passphrase, or the GitHub token. OAuth `useAuth().mode` on the client is not this module. Server mode stays `TRADING_MODE`. `GET /api/settings/mode` returns the raw env string, which can be `DISABLED`. `getServerTradingMode` maps every non-`LIVE` value to `PAPER`. Read `be-settings` before treating those two as the same string.
