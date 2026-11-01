/**
 * API route auth guard
 *
 * Two auth modes:
 * 1. Session cookie — browser UI login (passphrase → bcrypt → HTTP-only cookie)
 * 2. API key header  — agent/service calls (x-api-key or Authorization: Bearer)
 *
 * The agent on OpenShift uses (2) via ALTOGUARDA_API_KEY env var.
 * The dashboard UI uses (1) via login page.
 */

import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { timingSafeEqual } from "crypto";

const SESSION_COOKIE = "altoguarda_session";

export interface AuthSession {
  sessionId: string;
  expiresAt: Date;
  authMethod: "session" | "api-key";
}

/* ── API Key validation ─────────────────────────────────── */

function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/**
 * Validate API key from request headers.
 * Checks x-api-key header and Authorization: Bearer header.
 */
async function validateApiKey(): Promise<AuthSession | null> {
  const agentApiKey = process.env.AGENT_API_KEY;
  if (!agentApiKey) return null;

  const headerStore = await headers();
  const xApiKey = headerStore.get("x-api-key");
  const authHeader = headerStore.get("authorization");

  let providedKey: string | null = null;

  if (xApiKey) {
    providedKey = xApiKey;
  } else if (authHeader?.startsWith("Bearer ")) {
    providedKey = authHeader.slice(7);
  }

  if (!providedKey) return null;

  if (safeCompare(providedKey, agentApiKey)) {
    return {
      sessionId: "agent-api-key",
      expiresAt: new Date(Date.now() + 86400000),
      authMethod: "api-key",
    };
  }

  return null;
}

/* ── Session cookie validation ──────────────────────────── */

async function validateSession(): Promise<AuthSession | null> {
  try {
    const cookieStore = await cookies();
    const sessionId = cookieStore.get(SESSION_COOKIE)?.value;
    if (!sessionId) return null;

    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.sessionId, sessionId))
      .limit(1);

    if (!session) return null;
    if (new Date(session.expiresAt) < new Date()) return null;

    return {
      sessionId: session.sessionId,
      expiresAt: new Date(session.expiresAt),
      authMethod: "session",
    };
  } catch {
    return null;
  }
}

/* ── Public API ─────────────────────────────────────────── */

/**
 * Get the current session (cookie or API key).
 */
export async function getSession(): Promise<AuthSession | null> {
  // API key takes priority (agent calls don't have cookies)
  const apiKeySession = await validateApiKey();
  if (apiKeySession) return apiKeySession;

  return validateSession();
}

/**
 * Require valid auth or return 401.
 * Accepts either session cookie or API key.
 */
export async function requireAuth(): Promise<
  | { session: AuthSession; error: null }
  | { session: null; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "Unauthorized", message: "Valid session or API key required" },
        { status: 401 }
      ),
    };
  }
  return { session, error: null };
}
