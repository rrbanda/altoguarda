/**
 * SWR fetcher — standard JSON fetcher with error handling.
 *
 * Throws on non-2xx responses so SWR can surface errors.
 * Redirects to /login on 401.
 */

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function fetcher<T>(url: string): Promise<T> {
  const res = await fetch(url);

  if (res.status === 401) {
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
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
