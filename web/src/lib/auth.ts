/**
 * Auth service — session creation, validation, destruction
 *
 * V1 is single-user with passphrase login.
 * PAPER mode: session auth is sufficient for approvals.
 * LIVE mode: Ed25519 signature required (future).
 */

import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { sessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Verify the login passphrase against the stored bcrypt hash.
 */
/**
 * Default dev-mode hash for passphrase "altoguarda" (bcrypt cost 12).
 * In production, always set AUTH_PASSPHRASE_HASH via env.
 */
const DEV_PASSPHRASE_HASH =
  "$2b$12$E9UIjLT0BI5G6sdvHQlpH.qK4pYDg3PE7mHayD4lk6T4VZ8VaK0S2";

export async function verifyPassphrase(passphrase: string): Promise<boolean> {
  const hash = process.env.AUTH_PASSPHRASE_HASH || DEV_PASSPHRASE_HASH;
  return bcrypt.compare(passphrase, hash);
}

/**
 * Create a new session and return the session ID.
 */
export async function createSession(
  ipAddress?: string,
  userAgent?: string
): Promise<{ sessionId: string; expiresAt: Date }> {
  const sessionId = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    sessionId,
    expiresAt,
    ipAddress: ipAddress ?? null,
    userAgent: userAgent ?? null,
  });

  return { sessionId, expiresAt };
}

/**
 * Destroy a session by ID.
 */
export async function destroySession(sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.sessionId, sessionId));
}

/**
 * Clean up expired sessions (call periodically).
 */
export async function cleanupExpiredSessions(): Promise<number> {
  const result = await db.execute(
    `DELETE FROM sessions WHERE expires_at < NOW()`
  );
  return Number(result.rowCount ?? 0);
}
