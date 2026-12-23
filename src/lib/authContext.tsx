import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { AuthUser } from '../types/cms.ts';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  loginWithPassword: (name: string, password: string, securityKey: string) => Promise<void>;
  logout: () => Promise<void>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let activeSessionToken: string | null = null;

export function getActiveSessionToken(): string | null {
  return activeSessionToken;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [memoryToken, setMemoryToken] = useState<string | null>(null);

  const loginWithPassword = useCallback(
    async (name: string, password: string, securityKey: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, password, securityKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sign in failed');
      }
      activeSessionToken = data.token;
      setMemoryToken(data.token);
      setUser(data.user);
    },
    [],
  );

  const logout = useCallback(async () => {
    activeSessionToken = null;
    setMemoryToken(null);
    setUser(null);
  }, []);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const tokenUsed = memoryToken;
      if (!tokenUsed) {
        throw new Error('Authentication required');
      }
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${tokenUsed}`);
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(input, { ...init, headers });
      // Only clear session if the 401 belongs to the currently active token.
      if (res.status === 401 && activeSessionToken === tokenUsed) {
        activeSessionToken = null;
        setMemoryToken(null);
        setUser(null);
      }
      return res;
    },
    [memoryToken],
  );

  const refreshUser = useCallback(async () => {
    const tokenUsed = memoryToken;
    if (!tokenUsed) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${tokenUsed}` },
      });
      if (res.ok && activeSessionToken === tokenUsed) {
        const data = await res.json();
        if (data?.user) setUser(data.user);
      }
    } catch {
      // ignore transient refresh failure
    }
  }, [memoryToken]);

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      user,
      loading: false,
      loginWithPassword,
      logout,
      authFetch,
      refreshUser,
    }),
    [user, loginWithPassword, logout, authFetch, refreshUser],
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
