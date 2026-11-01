/**
 * Auth.js (NextAuth v5) configuration
 *
 * GitHub OAuth login restricted to the ALLOWED_GITHUB_LOGIN.
 * Falls back to allowing any authenticated GitHub user in dev
 * if ALLOWED_GITHUB_LOGIN is not set (never do this in prod).
 */

import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "@/lib/db";
import {
  authUsers,
  authAccounts,
  authSessions,
  authVerificationTokens,
} from "@/db/schema";

const ALLOWED_GITHUB_LOGIN = process.env.ALLOWED_GITHUB_LOGIN; // e.g. "rrbanda"

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: authUsers,
    accountsTable: authAccounts,
    sessionsTable: authSessions,
    verificationTokensTable: authVerificationTokens,
  }),
  providers: [
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    }),
  ],
  session: {
    strategy: "database",
    maxAge: 30 * 24 * 60 * 60, // 30 days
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
});
