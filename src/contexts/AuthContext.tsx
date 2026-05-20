/**
 * Auth state held in React context. SecureStore is the source of truth for
 * tokens; this context just mirrors who is logged in and exposes login /
 * register / logout.
 *
 * On mount, reads the cached user from SecureStore so the app can decide
 * (auth) vs (tabs) routing before showing the first frame.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, tokenStore, setAuthLostHandler, ApiError } from "../services/api";

interface User {
  _id: string;
  name: string;
  email: string;
  role: "admin" | "technician" | "Mechanics";
}

interface LoginResponse {
  success?: boolean;
  user: User;
  accessToken: string;
  refreshToken: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  /** True once we've finished reading the stored session on mount. Use this
   *  to gate the navigator from flashing to /login for a logged-in user. */
  isHydrated: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (name: string, email: string, password: string, role: "admin" | "technician") =>
    Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  // ── Hydrate from SecureStore on mount ────────────────────────────────────
  useEffect(() => {
    (async () => {
      const cached = await tokenStore.getUser();
      if (cached) setUser(cached as User);
      setIsHydrated(true);
    })();
  }, []);

  // ── Wire api.ts → context: when refresh fails, this context clears state.
  useEffect(() => {
    setAuthLostHandler(() => setUser(null));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const result = await api<LoginResponse>("/users/login", {
        method: "POST",
        body: { email: email.trim().toLowerCase(), password },
        auth: false,
      });
      if (!result?.user || !result?.accessToken) {
        return { ok: false, error: "Invalid response from server" };
      }
      await tokenStore.saveSession(result.accessToken, result.refreshToken, result.user);
      setUser(result.user);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof ApiError ? err.message : "Login failed" };
    }
  }, []);

  const register = useCallback(async (
    name: string, email: string, password: string, role: "admin" | "technician"
  ) => {
    try {
      const result = await api<LoginResponse>("/users/register", {
        method: "POST",
        body: { name: name.trim(), email: email.trim().toLowerCase(), password, role },
        auth: false,
      });
      if (!result?.user || !result?.accessToken) {
        return { ok: false, error: "Invalid response from server" };
      }
      await tokenStore.saveSession(result.accessToken, result.refreshToken, result.user);
      setUser(result.user);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof ApiError ? err.message : "Registration failed" };
    }
  }, []);

  const signOut = useCallback(async () => {
    // Fire-and-forget the server-side logout; user is signed out locally
    // regardless of whether the server responds.
    api("/users/logout", { method: "POST" }).catch(() => { /* ignore */ });
    await tokenStore.clearSession();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isHydrated,
        login,
        register,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
