'use client';

import type { AuthSessionResponse, AuthUserDto, RoleCode } from '@estudent/contracts';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { apiRequest, refreshSessionOnce, setAccessToken } from '@/lib/api-client';

interface AuthContextValue {
  user: AuthUserDto | null;
  isBootstrapping: boolean;
  setSession: (session: AuthSessionResponse) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getRoleHomePath(locale: string, roleCode: RoleCode): string {
  switch (roleCode) {
    case 'SUPER_ADMIN':
      return `/${locale}/admin/`;
    case 'TEACHER':
      return `/${locale}/teacher/`;
    case 'STUDENT':
      return `/${locale}/student/`;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      const restored = await refreshSessionOnce();
      if (!active) return;
      if (restored) {
        setAccessToken(restored.accessToken);
        setUser(restored.user);
      }
      setIsBootstrapping(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const setSession = useCallback((session: AuthSessionResponse) => {
    setAccessToken(session.accessToken);
    setUser(session.user);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const me = await apiRequest<AuthUserDto>('/auth/me');
      setUser(me);
    } catch {
      setAccessToken(null);
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', body: {} });
    } catch {
      // Clear client state regardless of network failure
    } finally {
      setAccessToken(null);
      setUser(null);
      queryClient.clear();
      if (
        typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator &&
        navigator.serviceWorker.controller
      ) {
        navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_PRIVATE_STATE' });
      }
    }
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isBootstrapping,
      setSession,
      logout,
      refreshUser,
    }),
    [user, isBootstrapping, setSession, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
