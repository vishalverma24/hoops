import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, USE_MOCKS } from '../api/client';
import { mockUsers } from '../api/mock';
import type { AuthResponse, Role, SignupRequest, User } from '../api/types';
import { tokenStore } from './tokenStore';

const USER_KEY = 'hoops-user';

interface AuthValue {
  user: User | null;
  /** Anonymous visitors act as VIEWER. */
  role: Role;
  login: (email: string, password: string) => Promise<User>;
  /** Self sign-up always creates a PLAYER account. */
  signup: (req: SignupRequest) => Promise<User>;
  /** Sign in with the ID token from "Continue with Google": signs in, or creates a Player account. */
  loginWithGoogle: (credential: string) => Promise<User>;
  /** Mock mode only: sign in as a demo user for a role. */
  loginAs: (key: keyof typeof mockUsers) => User;
  logout: () => void;
  /** The account's name changed (Profile page): show the new one. */
  rename: (name: string) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

function loadUser(): User | null {
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(loadUser);

  useEffect(() => {
    try {
      if (user) sessionStorage.setItem(USER_KEY, JSON.stringify(user));
      else sessionStorage.removeItem(USER_KEY);
    } catch {
      /* ignore */
    }
  }, [user]);

  const login = useCallback(async (email: string, password: string) => {
    if (USE_MOCKS) {
      const found = Object.values(mockUsers).find((u) => u.email === email) ?? mockUsers.PLAYER;
      tokenStore.set('mock-token');
      setUser(found);
      return found;
    }
    const res = await api<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } });
    tokenStore.set(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(async (req: SignupRequest) => {
    if (USE_MOCKS) {
      const u: User = { id: `u-${Date.now()}`, name: req.name, email: req.email, role: 'PLAYER' };
      tokenStore.set('mock-token');
      setUser(u);
      return u;
    }
    const res = await api<AuthResponse>('/auth/signup', { method: 'POST', body: req });
    tokenStore.set(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const loginWithGoogle = useCallback(async (credential: string) => {
    const res = await api<AuthResponse>('/auth/google', { method: 'POST', body: { credential } });
    tokenStore.set(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  // The API answered 401 (token expired): forget the user so the UI shows "Sign in".
  useEffect(() => {
    const onSignedOut = () => setUser(null);
    window.addEventListener('hoops:signed-out', onSignedOut);
    return () => window.removeEventListener('hoops:signed-out', onSignedOut);
  }, []);

  const loginAs = useCallback((key: keyof typeof mockUsers) => {
    const u = mockUsers[key];
    tokenStore.set('mock-token');
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  const rename = useCallback((name: string) => setUser((u) => (u ? { ...u, name } : u)), []);

  const value: AuthValue = {
    rename,
    user,
    role: user?.role ?? 'VIEWER',
    login,
    signup,
    loginWithGoogle,
    loginAs,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** Where each role lands after signing in. */
export function homeFor(user: User): string {
  switch (user.role) {
    case 'ADMIN':
      return '/admin';
    case 'SCORER':
      return '/scorer';
    case 'PLAYER':
      return '/me';
    default:
      return '/';
  }
}
