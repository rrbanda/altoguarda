"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { Lock, AlertCircle, Loader2 } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const result = await login(passphrase);
    setLoading(false);

    if (result.ok) {
      router.push("/");
    } else {
      setError(result.error ?? "Login failed");
      setPassphrase("");
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background overflow-hidden">
      {/* Animated gradient orbs */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/4 top-1/4 h-96 w-96 rounded-full bg-accent/20 blur-[120px] animate-float-1" />
        <div className="absolute right-1/4 top-1/3 h-80 w-80 rounded-full bg-profit/15 blur-[100px] animate-float-2" />
        <div className="absolute left-1/3 bottom-1/4 h-72 w-72 rounded-full bg-paper-mode/15 blur-[100px] animate-float-3" />
      </div>

      <div className="relative z-10 w-full max-w-sm space-y-8 px-6 animate-fade-up">
        {/* Logo */}
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/10 ring-1 ring-accent/20 text-accent text-xl font-bold shadow-[var(--glow-accent)]">
            RB
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight gradient-text">
            Altoguarda
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter your passphrase to continue
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="passphrase"
              className="sr-only"
            >
              Passphrase
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="passphrase"
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Passphrase"
                autoFocus
                autoComplete="current-password"
                required
                className="w-full rounded-xl border border-border bg-card/80 backdrop-blur-sm py-3.5 pl-11 pr-4 text-sm placeholder:text-muted-foreground transition-all duration-200 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 focus:shadow-[var(--glow-accent)]"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-loss/10 px-4 py-2.5 text-sm text-loss ring-1 ring-loss/20">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !passphrase}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3.5 text-sm font-semibold text-accent-foreground shadow-[var(--shadow-md)] transition-all duration-200 hover:shadow-[var(--glow-accent)] hover:brightness-110 disabled:opacity-50 active:scale-[0.98]"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in…
              </>
            ) : (
              "Sign in"
            )}
          </button>
        </form>

        {/* Mode indicator */}
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-paper-mode/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest text-paper-mode ring-1 ring-paper-mode/20">
            <span className="h-1.5 w-1.5 rounded-full bg-paper-mode" />
            PAPER MODE
          </span>
        </div>
      </div>
    </div>
  );
}
