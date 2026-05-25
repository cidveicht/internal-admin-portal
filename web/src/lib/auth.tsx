import {
  createContext, ReactNode, useCallback, useContext,
  useEffect, useMemo, useState,
} from 'react';
import { api, ApiError, getToken, setToken } from './api';

export type Role = 'admin' | 'manager' | 'analyst' | 'viewer';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
}

interface AuthContextValue {
  user: User | null;
  status: 'loading' | 'authenticated' | 'anonymous';
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthContextValue['status']>('loading');

  // On boot, if there's a token, try to load /me. If it fails we silently
  // drop the token: there's no useful difference between "expired" and
  // "tampered" here.
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setStatus('anonymous');
      return;
    }
    let cancelled = false;
    api<{ user: User }>('/api/v1/auth/me')
      .then(res => {
        if (cancelled) return;
        setUser(res.user);
        setStatus('authenticated');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Distinguish auth failures from transient network problems. Only
        // the former should sign the user out; a flaky wifi blip shouldn't.
        const status = err instanceof ApiError ? err.status : null;
        if (status === 401 || status === 403) {
          setToken(null);
          setStatus('anonymous');
        } else {
          // Keep the token; treat as anonymous for this session and let the
          // user retry by reloading. The next /me call after the network
          // recovers will succeed.
          setStatus('anonymous');
        }
      });
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api<{ token: string; user: User }>('/api/v1/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(res.token);
    setUser(res.user);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setStatus('anonymous');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, logout }),
    [user, status, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function hasRole(user: User | null, ...roles: Role[]): boolean {
  return !!user && roles.includes(user.role);
}
