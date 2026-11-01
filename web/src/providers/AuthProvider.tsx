"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";

interface AuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  mode: string;
  expiresAt: string | null;
}

interface AuthContextType extends AuthState {
  login: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  isLoading: true,
  mode: "PAPER",
  expiresAt: null,
  login: async () => ({ ok: false }),
  logout: async () => {},
  checkSession: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<AuthState>({
    isAuthenticated: false,
    isLoading: true,
    mode: "PAPER",
    expiresAt: null,
  });

  const checkSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = await res.json();
        setState({
          isAuthenticated: true,
          isLoading: false,
          mode: data.mode ?? "PAPER",
          expiresAt: data.expiresAt,
        });
      } else {
        setState({
          isAuthenticated: false,
          isLoading: false,
          mode: "PAPER",
          expiresAt: null,
        });
      }
    } catch {
      setState({
        isAuthenticated: false,
        isLoading: false,
        mode: "PAPER",
        expiresAt: null,
      });
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const login = useCallback(
    async (
      passphrase: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ passphrase }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return { ok: false, error: data.error ?? "Login failed" };
        }

        await checkSession();
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error" };
      }
    },
    [checkSession]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setState({
      isAuthenticated: false,
      isLoading: false,
      mode: "PAPER",
      expiresAt: null,
    });
    router.push("/login");
  }, [router]);

  return (
    <AuthContext.Provider
      value={{ ...state, login, logout, checkSession }}
    >
      {children}
    </AuthContext.Provider>
  );
}
