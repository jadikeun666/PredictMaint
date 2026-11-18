import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { clearTokens, getRefresh, refreshAccess, request, setAuthLostHandler, setTokens } from "../api/client";
import type { User } from "../api/types";

export interface AuthValue { user: User | null; loading: boolean; login(username: string, password: string): Promise<void>; logout(): void }
export const AuthContext = createContext<AuthValue | null>(null);
export function useAuth() {
  const v = useContext(AuthContext);
  if (!v) throw new Error("AuthProvider tidak ada");
  return v;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => getRefresh() !== null);

  useEffect(() => {
    setAuthLostHandler(() => setUser(null));
    if (getRefresh() === null) return;
    refreshAccess().then(() => request<User>("/api/v1/users/me/")).then(setUser).catch(() => clearTokens()).finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const t = await request<{ access: string; refresh: string }>("/api/v1/auth/token/", { method: "POST", body: { username, password } });
    setTokens(t.access, t.refresh);
    setUser(await request<User>("/api/v1/users/me/"));
  }, []);
  const logout = useCallback(() => { clearTokens(); setUser(null); }, []);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
