/**
 * Hermes Dashboard REST client — server-side only.
 *
 * Handles auth (login + session cookie) and proxies requests to the
 * deployed Hermes agent's dashboard API. Used by thread routes and
 * agent-status endpoint.
 *
 * Adapted from portal/src/lib/hermes-client.ts
 */

const HERMES_DASHBOARD_URL = process.env.HERMES_DASHBOARD_URL || "";
const HERMES_AUTH_PROVIDER = process.env.HERMES_AUTH_PROVIDER || "basic";
const HERMES_AUTH_USERNAME = process.env.HERMES_AUTH_USERNAME || "admin";
const HERMES_AUTH_PASSWORD = process.env.HERMES_AUTH_PASSWORD || "";

let _cachedToken: { token: string; expiresAt: number } | null = null;

export async function hermesAccessToken(): Promise<string> {
  if (_cachedToken && Date.now() < _cachedToken.expiresAt) {
    return _cachedToken.token;
  }

  if (HERMES_AUTH_PROVIDER === "guest") {
    const resp = await fetch(`${HERMES_DASHBOARD_URL}/auth/guest-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });

    if (!resp.ok) {
      console.warn(
        "[hermes-client] guest login failed, trying anonymous access"
      );
      _cachedToken = { token: "", expiresAt: Date.now() + 50 * 60 * 1000 };
      return "";
    }

    const token = extractTokenFromResponse(resp);
    _cachedToken = { token, expiresAt: Date.now() + 50 * 60 * 1000 };
    return token;
  }

  const resp = await fetch(`${HERMES_DASHBOARD_URL}/auth/password-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: HERMES_AUTH_PROVIDER,
      username: HERMES_AUTH_USERNAME,
      password: HERMES_AUTH_PASSWORD,
    }),
  });

  if (!resp.ok) {
    throw new Error(`Hermes login failed: ${resp.status}`);
  }

  const token = extractTokenFromResponse(resp);
  if (!token) throw new Error("Hermes login: no access token cookie");

  _cachedToken = { token, expiresAt: Date.now() + 50 * 60 * 1000 };
  return token;
}

function extractTokenFromResponse(resp: Response): string {
  const cookies = resp.headers.getSetCookie?.() ?? [];
  for (const cookie of cookies) {
    const match = cookie.match(
      /(?:__Host-|__Secure-)?hermes_session_at=([^;]+)/
    );
    if (match) return decodeURIComponent(match[1]);
  }

  const raw = resp.headers.get("set-cookie") ?? "";
  const match = raw.match(
    /(?:__Host-|__Secure-)?hermes_session_at=([^;]+)/
  );
  if (match) return decodeURIComponent(match[1]);

  return "";
}

export function hermesCookieHeader(token: string): string {
  return [
    `hermes_session_at=${token}`,
    `__Secure-hermes_session_at=${token}`,
    `__Host-hermes_session_at=${token}`,
  ].join("; ");
}

export async function hermesGet(path: string): Promise<Response> {
  const token = await hermesAccessToken();
  return fetch(`${HERMES_DASHBOARD_URL}${path}`, {
    headers: { Cookie: hermesCookieHeader(token) },
  });
}

export async function hermesPost(
  path: string,
  body?: unknown
): Promise<Response> {
  const token = await hermesAccessToken();
  return fetch(`${HERMES_DASHBOARD_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: hermesCookieHeader(token),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

export async function hermesPatch(
  path: string,
  body: unknown
): Promise<Response> {
  const token = await hermesAccessToken();
  return fetch(`${HERMES_DASHBOARD_URL}${path}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: hermesCookieHeader(token),
    },
    body: JSON.stringify(body),
  });
}

export async function hermesDelete(path: string): Promise<Response> {
  const token = await hermesAccessToken();
  return fetch(`${HERMES_DASHBOARD_URL}${path}`, {
    method: "DELETE",
    headers: { Cookie: hermesCookieHeader(token) },
  });
}

export { HERMES_DASHBOARD_URL };
