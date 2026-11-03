import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import {
  activate as activateCloud,
  deactivate as deactivateCloud,
  flush as flushCloud,
  start as startCloud,
  resume as resumeCloud,
  pushAccount,
} from "./cloudSync";

const TOKEN_KEY = "rdt_token";
const USER_KEY = "rdt_user";
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY)) || null;
    } catch {
      return null;
    }
  });
  const [checking, setChecking] = useState(Boolean(token));

  const logoutLocal = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken("");
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    (async () => {
      // Pehle cloud se latest business data le aao, phir user validate karo.
      await resumeCloud();
      if (cancelled) return;
      startCloud();
      try {
        const res = await api.get("/auth/me");
        if (cancelled) return;
        setUser(res.data);
        localStorage.setItem(USER_KEY, JSON.stringify(res.data));
      } catch {
        if (!cancelled) {
          deactivateCloud();
          logoutLocal();
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, logoutLocal]);

  const applySession = useCallback(async (data) => {
    localStorage.setItem(TOKEN_KEY, data.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    // Pehle us user ka apna data load karo, phir UI ko login dikhao.
    await activateCloud(data.user);
    setToken(data.access_token);
    setUser(data.user);
    return data.user;
  }, []);

  const login = useCallback(
    async (identifier, password) => {
      const res = await api.post("/auth/login", { identifier: identifier.trim(), password });
      return applySession(res.data);
    },
    [applySession],
  );

  const signup = useCallback(
    async ({ name, phone, password, email }) => {
      // Account bana deta hai, lekin login nahi karta - user ko phir se
      // login screen par apne number + password se login karna hota hai.
      const res = await api.post("/auth/signup", {
        name: name.trim(),
        phone: phone.trim(),
        password,
        email: email?.trim() || undefined,
      });
      // Naye account ko cloud par bhi bana do.
      pushAccount(phone.trim());
      return res.data.user;
    },
    [],
  );

  const loginWithOtp = useCallback(
    async (identifier, code) => {
      const res = await api.post("/auth/otp/verify", {
        identifier: identifier.trim(),
        code: String(code).trim(),
      });
      return applySession(res.data);
    },
    [applySession],
  );

  // Firebase Phone Auth se verified hua user -> local session me convert karo.
  const loginWithFirebaseUser = useCallback(
    async (firebaseUser) => {
      const phoneDigits = String(firebaseUser?.phoneNumber || "").replace(/\D/g, "");
      const identifier = phoneDigits ? `91${phoneDigits.slice(-10)}` : String(firebaseUser?.email || "");
      const me = await api.get(`/auth/lookup?identifier=${encodeURIComponent(identifier)}`);
      const sessionUser = me.data || {};
      const user = {
        id: sessionUser.id,
        email: sessionUser.email,
        name: sessionUser.name,
        phone: sessionUser.phone,
        role: sessionUser.role,
      };
      const session = {
        access_token: `offline:${user.id}`,
        token_type: "bearer",
        user,
      };
      return applySession(session);
    },
    [applySession],
  );

  const resetPassword = useCallback(async (identifier, code, newPassword) => {
    const res = await api.post("/auth/password-reset", {
      identifier: identifier.trim(),
      code: String(code).trim(),
      new_password: newPassword,
    });
    // Naya password cloud par bhi update kar do.
    pushAccount(identifier.trim());
    return res.data;
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await api.get("/auth/me");
    setUser(res.data);
    localStorage.setItem(USER_KEY, JSON.stringify(res.data));
    return res.data;
  }, []);

  const logout = useCallback(async () => {
    api.post("/auth/logout").catch(() => {});
    // Pending changes cloud par bhejo, phir sync band + active user hatao.
    try {
      await flushCloud();
    } catch {
      /* offline - local data safe hai */
    }
    deactivateCloud();
    logoutLocal();
  }, [logoutLocal]);

  const value = useMemo(
    () => ({
      token,
      user,
      checking,
      isAuthenticated: Boolean(token),
      login,
      signup,
      loginWithOtp,
      loginWithFirebaseUser,
      resetPassword,
      refreshUser,
      logout,
    }),
    [token, user, checking, login, signup, loginWithOtp, loginWithFirebaseUser, resetPassword, refreshUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return (
    useContext(AuthContext) || {
      user: null,
      checking: false,
      isAuthenticated: false,
      login: async () => {},
      signup: async () => {},
      loginWithOtp: async () => {},
      loginWithFirebaseUser: async () => {},
      resetPassword: async () => {},
      refreshUser: async () => {},
      logout: () => {},
    }
  );
}