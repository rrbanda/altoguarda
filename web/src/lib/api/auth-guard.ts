/**
 * API route auth guard
 *
 * Validates session cookie on every API request.
 * Returns 401 if no valid session exists.
 */

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sessions } from "@/db/schema";
import { eq, gt } from "drizzle-orm";

const SESSION_COOKIE = "altoguarda_session";

export interface AuthSession {
  sessionId: string;
  expiresAt: Date;
}

/**
 * Validate the current request's session.
 * Returns the session if valid, null otherwise.
 */
export async function getSession(): Promise<AuthSession | null> {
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
    };
  } catch {
    return null;
  }
}

/**
 * Require a valid session or return 401.
 * Use at the top of protected API routes.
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
        { error: "Unauthorized", message: "Valid session required" },
        { status: 401 }
      ),
    };
  }
  return { session, error: null };
}
