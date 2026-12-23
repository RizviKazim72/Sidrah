/**
 * @file AuthContext.tsx
 * @description React Context managing user authentication, profile state,
 * skip-interval preferences (5s/10s/15s), and backend server URL configuration.
 */

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, initApiConfig, setAuthToken, sidraApi } from '../services/api';
import { SkipInterval, UserProfile } from '../types/sidra';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  sessionError: string | null;
  retrySession: () => Promise<void>;
  signInWithPhone: (phone: string, displayName?: string) => Promise<void>;
  signInWithGoogle: (payload: {
    googleId: string;
    email: string;
    displayName?: string;
    avatarUrl?: string;
  }) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName?: string) => Promise<void>;
  updateProfile: (payload: {
    displayName?: string;
    preferredSkipSeconds?: SkipInterval;
  }) => Promise<void>;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const retrySession = useCallback(async () => {
      setIsLoading(true);
      setSessionError(null);
      try {
        const { token } = await initApiConfig();
        if (token) {
          const res = await sidraApi.getMe();
          setUser(res.user);
        }
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          await setAuthToken(null);
        } else {
          setSessionError('Could not restore your session. Check your connection and retry.');
        }
        setUser(null);
      } finally {
        setIsLoading(false);
      }
  }, []);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => { if (!cancelled) void retrySession(); });
    return () => { cancelled = true; };
  }, [retrySession]);

  const signInWithPhone = async (phone: string, displayName?: string) => {
    const res = await sidraApi.phoneAuth(phone, displayName);
    await setAuthToken(res.token);
    setUser(res.user);
  };

  const signInWithGoogle = async (payload: {
    googleId: string;
    email: string;
    displayName?: string;
    avatarUrl?: string;
  }) => {
    const res = await sidraApi.googleAuth(payload);
    await setAuthToken(res.token);
    setUser(res.user);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const res = await sidraApi.emailLogin(email, password);
    await setAuthToken(res.token);
    setUser(res.user);
  };

  const registerWithEmail = async (email: string, password: string, displayName?: string) => {
    const res = await sidraApi.emailRegister(email, password, displayName);
    await setAuthToken(res.token);
    setUser(res.user);
  };

  const updateProfile = async (payload: {
    displayName?: string;
    preferredSkipSeconds?: SkipInterval;
  }) => {
    const res = await sidraApi.updateProfile(payload);
    setUser(res.user);
  };

  const refreshUser = async () => {
    const res = await sidraApi.getMe();
    setUser(res.user);
  };

  const signOut = async () => {
    await setAuthToken(null);
    setUser(null);
    setSessionError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        sessionError,
        retrySession,
        signInWithPhone,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        updateProfile,
        refreshUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
