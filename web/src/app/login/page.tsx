"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { AlertCircle, Loader2 } from "lucide-react";

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0 1 12 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
    </svg>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading: authLoading, checkSession } = useAuth();

  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [passphraseLoading, setPassphraseLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [githubAvailable, setGithubAvailable] = useState(false);

  const callbackError = searchParams.get("error");

  useEffect(() => {
    if (isAuthenticated && !authLoading) {
      router.push("/");
    }
  }, [isAuthenticated, authLoading, router]);

  useEffect(() => {
    if (callbackError === "AccessDenied") {
      setError("Access denied. Your GitHub account is not authorized.");
    } else if (callbackError === "Configuration") {
      setError(
        "GitHub OAuth is not configured. Use the passphrase below, or set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET."
      );
    } else if (callbackError) {
      setError("Authentication failed. Please try again.");
    }
  }, [callbackError]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/providers")
      .then((res) => (res.ok ? res.json() : {}))
      .then((providers: Record<string, unknown>) => {
        if (!cancelled) {
          setGithubAvailable(Boolean(providers?.github));
        }
      })
      .catch(() => {
        if (!cancelled) setGithubAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handlePassphraseLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPassphraseLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof data.error === "string" ? data.error : "Invalid passphrase"
        );
        return;
      }
      await checkSession();
      router.push("/");
    } catch {
      setError("Login failed. Please try again.");
    } finally {
      setPassphraseLoading(false);
    }
  }

  async function handleGitHubLogin() {
    setError(null);
    if (!githubAvailable) {
      setError(
        "GitHub OAuth is not configured. Add AUTH_GITHUB_ID and AUTH_GITHUB_SECRET to web/.env.local."
      );
      return;
    }
    setOauthLoading(true);
    const csrfRes = await fetch("/api/auth/csrf");
    const { csrfToken } = await csrfRes.json();

    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/api/auth/signin/github";

    const csrfInput = document.createElement("input");
    csrfInput.type = "hidden";
    csrfInput.name = "csrfToken";
    csrfInput.value = csrfToken;
    form.appendChild(csrfInput);

    document.body.appendChild(form);
    form.submit();
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/4 top-1/4 h-96 w-96 rounded-full bg-accent/20 blur-[120px] animate-float-1" />
        <div className="absolute right-1/4 top-1/3 h-80 w-80 rounded-full bg-profit/15 blur-[100px] animate-float-2" />
        <div className="absolute left-1/3 bottom-1/4 h-72 w-72 rounded-full bg-paper-mode/15 blur-[100px] animate-float-3" />
      </div>

      <div className="relative z-10 w-full max-w-sm space-y-8 px-6 animate-fade-up">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/10 ring-1 ring-accent/20 text-accent text-xl font-bold shadow-[var(--glow-accent)]">
            RB
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight gradient-text">
            Altoguarda
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to your trading dashboard
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl bg-loss/10 px-4 py-2.5 text-sm text-loss ring-1 ring-loss/20">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handlePassphraseLogin} className="space-y-3">
          <label className="block text-sm font-medium text-foreground">
            Passphrase
            <input
              type="password"
              autoComplete="current-password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none ring-accent/30 focus:ring-2"
              placeholder="Enter passphrase"
              required
            />
          </label>
          <button
            type="submit"
            disabled={passphraseLoading || !passphrase}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3.5 text-sm font-semibold text-accent-foreground shadow-[var(--shadow-md)] transition-all duration-200 hover:opacity-90 disabled:opacity-50 active:scale-[0.98]"
          >
            {passphraseLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : null}
            Sign in
          </button>
        </form>

        {githubAvailable && (
          <>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <div className="h-px flex-1 bg-border" />
              or
              <div className="h-px flex-1 bg-border" />
            </div>

            <button
              onClick={handleGitHubLogin}
              disabled={oauthLoading}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#24292f] py-3.5 text-sm font-semibold text-white shadow-[var(--shadow-md)] transition-all duration-200 hover:bg-[#2f363d] hover:shadow-lg disabled:opacity-50 active:scale-[0.98]"
            >
              {oauthLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <GitHubIcon className="h-5 w-5" />
              )}
              Continue with GitHub
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-accent" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
