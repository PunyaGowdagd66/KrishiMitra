import React, { createContext, useContext, useState, useCallback } from 'react';
import type { User } from '../types';
import { apiRequest, setTokensInMemory } from '../services/api';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    state: string;
    district: string;
    village: string;
    preferred_language: string;
  }) => Promise<User>;
  setSession: (access: string, refresh: string, user: User) => void;
  refreshProfile: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  const setSession = useCallback((access: string, refresh: string, u: User) => {
    setTokensInMemory(access, refresh);
    setUser(u);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{
      access_token: string;
      refresh_token: string;
      user: User;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setTokensInMemory(res.access_token, res.refresh_token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      full_name: string;
      email: string;
      phone: string;
      password: string;
      state: string;
      district: string;
      village: string;
      preferred_language: string;
    }) => {
      const res = await apiRequest<{
        access_token: string;
        refresh_token: string;
        user: User;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setTokensInMemory(res.access_token, res.refresh_token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const refreshProfile = useCallback(async () => {
    const me = await apiRequest<User>('/api/farmers/me');
    setUser(me);
  }, []);

  const logout = useCallback(() => {
    setTokensInMemory(null, null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        register,
        setSession,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
