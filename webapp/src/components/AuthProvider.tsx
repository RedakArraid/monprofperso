import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, tokenStore } from "@/lib/api";
import { AuthContext, type User } from "@/lib/auth";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const marker = tokenStore.get();
    if (!marker) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const me = await api<User>("/api/me");
      if (tokenStore.get() !== marker) return null;
      setUser(me);
      tokenStore.set(marker, me.role);
      return me;
    } catch {
      if (tokenStore.get() !== marker) return null;
      tokenStore.clear();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback((u: User) => {
    tokenStore.set(crypto.randomUUID(), u.role);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    void api("/api/auth/logout", { method: "POST" }).catch(() => {});
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isTeacher: Boolean(user && (user.role === "teacher" || user.teacher_id)),
      login,
      logout,
      refresh,
    }),
    [user, loading, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
