import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getAccessToken, setAccessToken } from "@/services/api";
import type { AthleteProfile, AuthUser } from "@/types";

interface AuthState {
  user: AuthUser | null;
  profile: AthleteProfile | Record<string, unknown> | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: Record<string, unknown>) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<AthleteProfile | Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get("/auth/me");
      setUser(res.data.data.user);
      setProfile(res.data.data.profile);
    } catch {
      setAccessToken(null);
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = async (email: string, password: string): Promise<AuthUser> => {
    const res = await api.post("/auth/login", { email, password });
    const { user: loggedUser, accessToken } = res.data.data;
    setAccessToken(accessToken);
    setUser(loggedUser);
    await refreshMe();
    return loggedUser;
  };

  const register = async (payload: Record<string, unknown>): Promise<AuthUser> => {
    const res = await api.post("/auth/register", payload);
    const { user: regUser, accessToken } = res.data.data;
    setAccessToken(accessToken);
    setUser(regUser);
    await refreshMe();
    return regUser;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setAccessToken(null);
      setUser(null);
      setProfile(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, login, register, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
