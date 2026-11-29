import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type User } from "./api";

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (e: string, p: string) => Promise<void>;
  loginWithTokens: (accessToken: string, refreshToken: string) => Promise<User>;
  logout: () => void;
}
const Ctx = createContext<AuthCtx>({
  user: null,
  loading: true,
  login: async () => {},
  loginWithTokens: async () => { throw new Error("not ready"); },
  logout: () => {},
});
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!localStorage.getItem("medsync-token")) { setLoading(false); return; }
    api.get("/auth/me").then((r) => setUser(r.data)).catch(() => localStorage.removeItem("medsync-token")).finally(() => setLoading(false));
  }, []);
  async function loginWithTokens(accessToken: string, refreshToken: string) {
    localStorage.setItem("medsync-token", accessToken);
    localStorage.setItem("medsync-refresh", refreshToken);
    const me = await api.get("/auth/me");
    setUser(me.data);
    return me.data as User;
  }
  async function login(email: string, password: string) {
    const r = await api.post("/auth/login", { email, password });
    await loginWithTokens(r.data.access_token, r.data.refresh_token);
  }
  function logout() {
    localStorage.removeItem("medsync-token"); localStorage.removeItem("medsync-refresh"); setUser(null);
  }
  return <Ctx.Provider value={{ user, loading, login, loginWithTokens, logout }}>{children}</Ctx.Provider>;
}
