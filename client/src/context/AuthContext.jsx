/**
 * Provides authentication state, JWT persistence, profile sync, and login/logout helpers.
 * Communicates with /auth/* endpoints using the strictly configured Axios apiClient.
 */
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import apiClient from "../api/client";

const AuthContext = createContext(null);

const TOKEN_KEY = "nivas_token";
const USER_KEY = "nivas_user";

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => readStoredUser());

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_KEY, nextToken);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  // Keeps localStorage and React user state synchronized after profile edits.
  const updateUser = useCallback((nextUser) => {
    if (!nextUser) return;
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const refreshProfile = useCallback(async () => {
    const { data } = await apiClient.get("/auth/me");
    if (data?.user) {
      updateUser(data.user);
    }
    return data?.user;
  }, [updateUser]);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const { data } = await apiClient.post("/auth/login", { email, password });
      const nextToken = data.token;
      const nextUser = data.user;

      if (!nextToken || !nextUser) {
        throw new Error("Unexpected login response from server.");
      }

      persistSession(nextToken, nextUser);
      return nextUser;
    },
    [persistSession]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      login,
      logout,
      updateUser,
      refreshProfile,
    }),
    [user, token, login, logout, updateUser, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
