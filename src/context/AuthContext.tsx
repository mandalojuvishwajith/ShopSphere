import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../api/client';
import { AuthUser, IndianAddress } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  defaultAddress: IndianAddress | null;
  loadingAuth: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  updateProfile: (patch: { name?: string; phone?: string }) => Promise<AuthUser>;
  saveAddress: (address: IndianAddress) => Promise<IndianAddress>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [defaultAddress, setDefaultAddress] = useState<IndianAddress | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setDefaultAddress(null);
      setLoadingAuth(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: AuthUser; defaultAddress: IndianAddress | null }>(
        '/api/auth/me'
      );
      setUser(res.user);
      setDefaultAddress(res.defaultAddress);
    } catch {
      setStoredToken(null);
      setUser(null);
      setDefaultAddress(null);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setStoredToken(res.accessToken);
      setUser(res.user);
      await refreshMe();
      return res.user;
    },
    [refreshMe]
  );

  const register = useCallback(
    async (payload: { name: string; email: string; phone: string; password: string }) => {
      const res = await apiRequest<{ accessToken: string; user: AuthUser }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setStoredToken(res.accessToken);
      setUser(res.user);
      await refreshMe();
      return res.user;
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore logout error if token already expired
    } finally {
      setStoredToken(null);
      setUser(null);
      setDefaultAddress(null);
    }
  }, []);

  const updateProfile = useCallback(async (patch: { name?: string; phone?: string }) => {
    const res = await apiRequest<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setUser(res.user);
    return res.user;
  }, []);

  const saveAddress = useCallback(async (address: IndianAddress) => {
    const res = await apiRequest<{ defaultAddress: IndianAddress }>('/api/auth/address', {
      method: 'PUT',
      body: JSON.stringify(address),
    });
    setDefaultAddress(res.defaultAddress);
    return res.defaultAddress;
  }, []);

  const value = useMemo(
    () => ({
      user,
      defaultAddress,
      loadingAuth,
      isAuthenticated: !!user,
      isAdmin: user?.role === 'admin',
      login,
      register,
      logout,
      refreshMe,
      updateProfile,
      saveAddress,
    }),
    [
      user,
      defaultAddress,
      loadingAuth,
      login,
      register,
      logout,
      refreshMe,
      updateProfile,
      saveAddress,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
