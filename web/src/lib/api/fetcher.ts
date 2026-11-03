/**
 * SWR fetcher — standard JSON fetcher with error handling.
 *
 * Throws on non-2xx responses so SWR can surface errors.
 * On 401: only navigate to /login if there is truly no session.
 * Never hard-bounce on a single 401 — that caused login↔home flash loops
 * when /api/auth/session looked valid but a data route returned 401.
 */

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

let loginRedirectInFlight = false;

async function redirectToLoginIfLoggedOut(): Promise<void> {
  if (typeof window === "undefined" || loginRedirectInFlight) return;
  // Already on login — do nothing
  if (window.location.pathname.startsWith("/login")) return;

  loginRedirectInFlight = true;
  try {
    const [meRes, sessionRes] = await Promise.all([
      fetch("/api/auth/me", { credentials: "same-origin" }),
      fetch("/api/auth/session", { credentials: "same-origin" }),
    ]);
    let hasOauthUser = false;
    if (sessionRes.ok) {
      const data = await sessionRes.json().catch(() => null);
      hasOauthUser = Boolean(data?.user);
    }
    // Only full-page navigate when both auth paths are gone
    if (!meRes.ok && !hasOauthUser) {
      const next = encodeURIComponent(
        window.location.pathname + window.location.search
      );
      window.location.href = `/login?next=${next}`;
      return;
    }
  } catch {
    /* stay put — transient network errors must not bounce the UI */
  } finally {
    // Allow a later genuine logout to redirect; cool down briefly
    setTimeout(() => {
      loginRedirectInFlight = false;
    }, 5_000);
  }
}

export async function fetcher<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin" });

  if (res.status === 401) {
    void redirectToLoginIfLoggedOut();
    throw new ApiError("Unauthorized", 401);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(
      body.error ?? body.message ?? `Request failed (${res.status})`,
      res.status
    );
  }

  return res.json();
}
