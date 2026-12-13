import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearStoredAuth,
  setUnauthorizedHandler,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '../services/api';
import { AuthUser } from '../types/auth';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (token: string, user: AuthUser) => void;
  updateUser: (user: AuthUser) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isJwtExpired(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof decoded.exp !== 'number') {
      return false;
    }
    return decoded.exp <= Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function loadInitialAuth(): { token: string | null; user: AuthUser | null } {
  const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
  const storedUserRaw = localStorage.getItem(USER_STORAGE_KEY);

  if (!storedToken || !storedUserRaw) {
    return { token: null, user: null };
  }

  if (isJwtExpired(storedToken)) {
    clearStoredAuth();
    return { token: null, user: null };
  }

  try {
    const parsedUser = JSON.parse(storedUserRaw) as AuthUser;
    if (
      typeof parsedUser?.id === 'number' &&
      typeof parsedUser?.email === 'string' &&
      (parsedUser?.role === 'user' || parsedUser?.role === 'admin')
    ) {
      return { token: storedToken, user: parsedUser };
    }
  } catch {
    // Ignore malformed localStorage data
  }

  clearStoredAuth();
  return { token: null, user: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<{ token: string | null; user: AuthUser | null }>(() =>
    loadInitialAuth()
  );

  const login = useCallback((token: string, user: AuthUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    setAuth({ token, user });
  }, []);

  const updateUser = useCallback((user: AuthUser) => {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    setAuth((current) => ({ ...current, user }));
  }, []);

  const logout = useCallback(() => {
    clearStoredAuth();
    setAuth({ token: null, user: null });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [logout]);

  return (
    <AuthContext.Provider
      value={{
        user: auth.user,
        token: auth.token,
        isAuthenticated: Boolean(auth.token && auth.user),
        isAdmin: auth.user?.role === 'admin',
        login,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
