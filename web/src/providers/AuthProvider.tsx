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
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  } | null;
  authMethod: "oauth" | "session" | null;
}

interface AuthContextType extends AuthState {
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  isLoading: true,
  mode: "PAPER",
  user: null,
  authMethod: null,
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
    user: null,
    authMethod: null,
  });

  const checkSession = useCallback(async () => {
    try {
      // Check Auth.js session first
      const oauthRes = await fetch("/api/auth/session");
      if (oauthRes.ok) {
        const data = await oauthRes.json();
        if (data?.user) {
          setState({
            isAuthenticated: true,
            isLoading: false,
            mode: "PAPER",
            user: data.user,
            authMethod: "oauth",
          });
          return;
        }
      }

      // Fallback: check legacy session
      const legacyRes = await fetch("/api/auth/me");
      if (legacyRes.ok) {
        const data = await legacyRes.json();
        setState({
          isAuthenticated: true,
          isLoading: false,
          mode: data.mode ?? "PAPER",
          user: null,
          authMethod: "session",
        });
        return;
      }

      setState({
        isAuthenticated: false,
        isLoading: false,
        mode: "PAPER",
        user: null,
        authMethod: null,
      });
    } catch {
      setState({
        isAuthenticated: false,
        isLoading: false,
        mode: "PAPER",
        user: null,
        authMethod: null,
      });
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const logout = useCallback(async () => {
    if (state.authMethod === "oauth") {
      // Auth.js signout via CSRF-protected POST
      const csrfRes = await fetch("/api/auth/csrf");
      const { csrfToken } = await csrfRes.json();
      await fetch("/api/auth/signout", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken }),
      });
    } else {
      await fetch("/api/auth/logout", { method: "POST" });
    }

    setState({
      isAuthenticated: false,
      isLoading: false,
      mode: "PAPER",
      user: null,
      authMethod: null,
    });
    router.push("/login");
  }, [router, state.authMethod]);

  return (
    <AuthContext.Provider value={{ ...state, logout, checkSession }}>
      {children}
    </AuthContext.Provider>
  );
}
