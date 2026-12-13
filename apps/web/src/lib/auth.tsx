import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, bindSession, refreshSession, setSession, type SessionUser } from './api';
import { queryClient } from './queryClient';

interface AuthState {
  user: SessionUser | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    bindSession(setUser);
    // Restore the session from the refresh cookie on page load.
    refreshSession().finally(() => setReady(true));
  }, []);

  const value: AuthState = {
    user,
    ready,
    login: async (email, password) => {
      setSession(await api('/auth/login', { method: 'POST', body: { email, password } }));
    },
    logout: async () => {
      await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
      setSession(null);
      queryClient.clear();
    },
    can: (permission) => !!user?.permissions.includes(permission),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
