/**
 * Auth.js (NextAuth v5) configuration
 *
 * GitHub OAuth login restricted to the ALLOWED_GITHUB_LOGIN.
 * Uses lazy initialization to avoid connecting to DB during `next build`.
 */

import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import {
  authUsers,
  authAccounts,
  authSessions,
  authVerificationTokens,
} from "@/db/schema";

const ALLOWED_GITHUB_LOGIN = process.env.ALLOWED_GITHUB_LOGIN;

/**
 * Dedicated non-proxied Drizzle instance for Auth.js adapter.
 * DrizzleAdapter needs a real PgDatabase (not a Proxy) for `is()` checks.
 * Lazy singleton — only creates the pool when DATABASE_URL exists.
 */
let _authDb: ReturnType<typeof drizzle> | undefined;

function getAuthDb() {
  if (!_authDb) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is required for auth");
    }
    const pool = new Pool({ connectionString: url, max: 3 });
    _authDb = drizzle(pool);
  }
  return _authDb;
}

const githubClientId = process.env.AUTH_GITHUB_ID;
const githubClientSecret = process.env.AUTH_GITHUB_SECRET;
const githubConfigured = Boolean(githubClientId && githubClientSecret);

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  return {
    adapter: DrizzleAdapter(getAuthDb(), {
      usersTable: authUsers,
      accountsTable: authAccounts,
      sessionsTable: authSessions,
      verificationTokensTable: authVerificationTokens,
    }),
    providers: [
      ...(githubConfigured
        ? [
            GitHub({
              clientId: githubClientId!,
              clientSecret: githubClientSecret!,
            }),
          ]
        : []),
    ],
    session: {
      strategy: "database",
      maxAge: 30 * 24 * 60 * 60,
    },
    pages: {
      signIn: "/login",
      error: "/login",
    },
    callbacks: {
      async signIn({ account, profile }) {
        if (account?.provider === "github" && profile) {
          const ghLogin = (profile as { login?: string }).login;

          if (ALLOWED_GITHUB_LOGIN) {
            const allowed = ALLOWED_GITHUB_LOGIN.split(",").map((s) =>
              s.trim().toLowerCase()
            );
            if (!ghLogin || !allowed.includes(ghLogin.toLowerCase())) {
              console.warn(
                `[auth] Denied GitHub login: ${ghLogin} (allowed: ${ALLOWED_GITHUB_LOGIN})`
              );
              return false;
            }
          }
        }
        return true;
      },
      async session({ session, user }) {
        if (session.user) {
          session.user.id = user.id;
        }
        return session;
      },
    },
    trustHost: true,
  };
});
