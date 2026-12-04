import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setSessionToken } from '../lib/api';
import { Role } from '../lib/enums';

export interface UserAssignment {
  id: string;
  eventId: string;
  role: Role;
  zoneId: string | null;
  onDuty: boolean;
}

export interface SessionUser {
  id: string;
  name: string;
  phone: string;
  assignments: UserAssignment[];
}

interface AuthContextValue {
  user: SessionUser | null;
  landingRoute: string;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  login: (phone: string, pin: string, eventId?: string) => Promise<{ user: SessionUser; landingRoute: string }>;
  logout: () => Promise<void>;
  getEventRole: (eventId: string) => Role | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ROLE_PRIORITY: Role[] = [
  'EVENT_DIRECTOR',
  'COMMAND_OPERATOR',
  'ZONE_LEAD',
  'SECURITY',
  'MEDICAL',
  'VENDOR_COORD',
  'VOLUNTEER',
  'AUDITOR',
];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [landingRoute, setLandingRoute] = useState<string>('/login');
  const [loading, setLoading] = useState<boolean>(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: SessionUser; landingRoute: string; token?: string }>('/api/auth/me');
      if (res.token) setSessionToken(res.token);
      setUser(res.user);
      setLandingRoute(res.landingRoute);
    } catch {
      setSessionToken(null);
      setUser(null);
      setLandingRoute('/login');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const login = useCallback(async (phone: string, pin: string, eventId?: string) => {
    const res = await apiRequest<{ user: SessionUser; landingRoute: string; token?: string }>(
      '/api/auth/login',
      { method: 'POST', body: { phone, pin, ...(eventId ? { eventId } : {}) } }
    );
    if (res.token) setSessionToken(res.token);
    setUser(res.user);
    setLandingRoute(res.landingRoute);
    return res;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setSessionToken(null);
      setUser(null);
      setLandingRoute('/login');
    }
  }, []);

  const getEventRole = useCallback(
    (eventId: string): Role | null => {
      if (!user) return null;
      const roles = user.assignments
        .filter((a) => a.eventId === eventId)
        .map((a) => a.role);
      for (const r of ROLE_PRIORITY) {
        if (roles.includes(r)) return r;
      }
      return null;
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{ user, landingRoute, loading, refreshAuth, login, logout, getEventRole }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
