import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  AuthScope,
  getAdminToken,
  getCustomerToken,
  setAdminToken,
  setCustomerToken,
} from '../api/client';
import { AuthUser, IndianAddress } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  adminUser: AuthUser | null;
  defaultAddress: IndianAddress | null;
  loadingAuth: boolean;
  loadingAdminAuth: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  loginAdmin: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  logoutAdmin: () => Promise<void>;
  refreshMe: () => Promise<void>;
  refreshAdminMe: () => Promise<void>;
  updateProfile: (patch: { name?: string; phone?: string }) => Promise<AuthUser>;
  saveAddress: (address: IndianAddress) => Promise<IndianAddress>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [defaultAddress, setDefaultAddress] = useState<IndianAddress | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const [loadingAdminAuth, setLoadingAdminAuth] = useState<boolean>(true);

  const refreshMe = useCallback(async () => {
    const token = getCustomerToken();
    if (!token) {
      setUser(null);
      setDefaultAddress(null);
      setLoadingAuth(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: AuthUser; defaultAddress: IndianAddress | null }>(
        '/api/auth/me',
        {},
        'customer'
      );
      setUser(res.user);
      setDefaultAddress(res.defaultAddress);
    } catch {
      setCustomerToken(null);
      setUser(null);
      setDefaultAddress(null);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  const refreshAdminMe = useCallback(async () => {
    const token = getAdminToken();
    if (!token) {
      setAdminUser(null);
      setLoadingAdminAuth(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: AuthUser }>(
        '/api/auth/me',
        {},
        'admin'
      );
      if (res.user.role !== 'admin') {
        setAdminToken(null);
        setAdminUser(null);
      } else {
        setAdminUser(res.user);
      }
    } catch {
      setAdminToken(null);
      setAdminUser(null);
    } finally {
      setLoadingAdminAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
    refreshAdminMe();
  }, [refreshMe, refreshAdminMe]);

  useEffect(() => {
    const handleExpired = (evt: Event) => {
      const detail = (evt as CustomEvent<{ scope: AuthScope }>).detail;
      if (detail?.scope === 'admin') {
        setAdminToken(null);
        setAdminUser(null);
      } else {
        setCustomerToken(null);
        setUser(null);
        setDefaultAddress(null);
      }
    };
    window.addEventListener('shopsphere:auth-expired', handleExpired);
    return () => window.removeEventListener('shopsphere:auth-expired', handleExpired);
  }, []);

  // Cross-tab storage sync for instant sign-out across open tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'shopsphere_admin_jwt' && !e.newValue) {
        setAdminUser(null);
      }
      if (e.key === 'shopsphere_customer_jwt' && !e.newValue) {
        setUser(null);
        setDefaultAddress(null);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (res.user.role === 'admin') {
        setAdminToken(res.accessToken);
        setAdminUser(res.user);
        setLoadingAdminAuth(false);
      } else {
        setCustomerToken(res.accessToken);
        setUser(res.user);
        await refreshMe();
      }
      return res.user;
    },
    [refreshMe]
  );

  const loginAdmin = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ accessToken: string; user: AuthUser }>(
      '/api/auth/admin/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      'admin'
    );
    setAdminToken(res.accessToken);
    setAdminUser(res.user);
    setLoadingAdminAuth(false);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      phone: string;
      password: string;
      confirmPassword: string;
    }) => {
      const res = await apiRequest<{ accessToken: string; user: AuthUser }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setCustomerToken(res.accessToken);
      setUser(res.user);
      await refreshMe();
      return res.user;
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      if (getCustomerToken()) {
        await apiRequest('/api/auth/logout', { method: 'POST' }, 'customer');
      }
    } catch {
      // ignore if token already expired/revoked
    } finally {
      setCustomerToken(null);
      setUser(null);
      setDefaultAddress(null);
      try {
        localStorage.removeItem('shopsphere_guest_bag_v2');
        localStorage.removeItem('shopsphere_guest_fav_v2');
      } catch {
        // ignore
      }
    }
  }, []);

  const logoutAdmin = useCallback(async () => {
    try {
      if (getAdminToken()) {
        await apiRequest('/api/auth/logout', { method: 'POST' }, 'admin');
      }
    } catch {
      // ignore if token already expired/revoked
    } finally {
      setAdminToken(null);
      setAdminUser(null);
      try {
        sessionStorage.removeItem('shopsphere_admin_cache');
      } catch {
        // ignore
      }
    }
  }, []);

  const updateProfile = useCallback(async (patch: { name?: string; phone?: string }) => {
    const res = await apiRequest<{ user: AuthUser }>(
      '/api/auth/profile',
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
      'customer'
    );
    setUser(res.user);
    return res.user;
  }, []);

  const saveAddress = useCallback(async (address: IndianAddress) => {
    const res = await apiRequest<{ defaultAddress: IndianAddress }>(
      '/api/auth/address',
      {
        method: 'PUT',
        body: JSON.stringify(address),
      },
      'customer'
    );
    setDefaultAddress(res.defaultAddress);
    return res.defaultAddress;
  }, []);

  const value = useMemo(
    () => ({
      user,
      adminUser,
      defaultAddress,
      loadingAuth,
      loadingAdminAuth,
      isAuthenticated: !!user,
      isAdmin: adminUser?.role === 'admin',
      login,
      loginAdmin,
      register,
      logout,
      logoutAdmin,
      refreshMe,
      refreshAdminMe,
      updateProfile,
      saveAddress,
    }),
    [
      user,
      adminUser,
      defaultAddress,
      loadingAuth,
      loadingAdminAuth,
      login,
      loginAdmin,
      register,
      logout,
      logoutAdmin,
      refreshMe,
      refreshAdminMe,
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
