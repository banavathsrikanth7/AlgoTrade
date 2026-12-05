import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { api, extractApiError, setAuthToken } from '../lib/api';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  riskProfile: 'conservative' | 'moderate' | 'aggressive';
  defaultCapital: number;
  commissionBps: number;
  createdAt: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authProvider: 'firebase' | 'jwt' | null;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, fullName: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: Partial<Pick<UserProfile, 'fullName' | 'riskProfile' | 'defaultCapital' | 'commissionBps'>>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authProvider, setAuthProvider] = useState<'firebase' | 'jwt' | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          setAuthToken(idToken);
          const { data } = await api.post('/auth/firebase-sync');
          setUser(data.user);
          setAuthProvider('firebase');
        } catch (err) {
          console.error('Firebase profile sync failed:', err);
          setAuthToken(null);
          setUser(null);
          setAuthProvider(null);
        }
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    try {
      const { data } = await api.post('/auth/login', { email, password });
      setAuthToken(data.token);
      setUser(data.user);
      setAuthProvider('jwt');
    } catch (err) {
      throw new Error(extractApiError(err, 'Invalid email or password.'));
    }
  }, []);

  const registerWithEmail = useCallback(async (email: string, password: string, fullName: string) => {
    try {
      const { data } = await api.post('/auth/register', { email, password, fullName });
      setAuthToken(data.token);
      setUser(data.user);
      setAuthProvider('jwt');
    } catch (err) {
      throw new Error(extractApiError(err, 'Registration failed.'));
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      setAuthToken(idToken);
      const { data } = await api.post('/auth/firebase-sync');
      setUser(data.user);
      setAuthProvider('firebase');
    } catch (err) {
      throw new Error(extractApiError(err, 'Google sign-in failed.'));
    }
  }, []);

  const logout = useCallback(async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setAuthToken(null);
    setUser(null);
    setAuthProvider(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const { data } = await api.get('/auth/me');
    setUser(data.user);
  }, []);

  const updateProfile = useCallback(
    async (
      patch: Partial<Pick<UserProfile, 'fullName' | 'riskProfile' | 'defaultCapital' | 'commissionBps'>>
    ) => {
      const { data } = await api.patch('/auth/profile', patch);
      setUser(data.user);
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authProvider,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        refreshProfile,
        updateProfile,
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
