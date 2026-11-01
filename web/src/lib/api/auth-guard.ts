/**
 * API route auth guard
 *
 * Three auth modes (checked in order):
 * 1. API key header  — agent/service calls (x-api-key or Authorization: Bearer)
 * 2. Auth.js session — GitHub OAuth via NextAuth v5
 * 3. Legacy session  — passphrase-based cookie (migration period only)
 */

import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { timingSafeEqual } from "crypto";
import { auth } from "@/lib/auth-config";

const LEGACY_SESSION_COOKIE = "altoguarda_session";

export interface AuthSession {
  sessionId: string;
  userId?: string;
  expiresAt: Date;
  authMethod: "api-key" | "oauth" | "session";
}

/* ── API Key validation ─────────────────────────────────── */

function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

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

/* ── Auth.js (NextAuth v5) session validation ───────────── */

async function validateOAuthSession(): Promise<AuthSession | null> {
  try {
    const session = await auth();
    if (!session?.user) return null;

    return {
      sessionId: `oauth-${session.user.id}`,
      userId: session.user.id ?? undefined,
      expiresAt: session.expires
        ? new Date(session.expires)
        : new Date(Date.now() + 86400000),
      authMethod: "oauth",
    };
  } catch {
    return null;
  }
}

/* ── Legacy session cookie validation (passphrase login) ── */

async function validateLegacySession(): Promise<AuthSession | null> {
  try {
    const cookieStore = await cookies();
    const sessionId = cookieStore.get(LEGACY_SESSION_COOKIE)?.value;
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

export async function getSession(): Promise<AuthSession | null> {
  // 1. API key (agent calls)
  const apiKeySession = await validateApiKey();
  if (apiKeySession) return apiKeySession;

  // 2. Auth.js OAuth session
  const oauthSession = await validateOAuthSession();
  if (oauthSession) return oauthSession;

  // 3. Legacy passphrase session (fallback during migration)
  return validateLegacySession();
}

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
