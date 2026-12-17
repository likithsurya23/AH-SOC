import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { restoreStoredSession } from '@/features/auth/services/auth.api';
import type { AuthUser } from '@/features/auth/types/auth.types';

interface AuthContextType {
  isAuthenticated: boolean;
  isHydrating: boolean;
  user: AuthUser | null;
  login: (user: AuthUser) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrating, setIsHydrating] = useState(true);

  useEffect(() => {
    let mounted = true;

    void restoreStoredSession()
      .then((restoredUser) => {
        if (mounted && restoredUser) {
          setUser(restoredUser);
        }
      })
      .finally(() => {
        if (mounted) {
          setIsHydrating(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const login = (userData: AuthUser) => {
    setUser(userData);
  };

  const logout = () => {
    setUser(null);
  };

  const isAuthenticated = user !== null;

  return (
    <AuthContext.Provider
      value={{ isAuthenticated, isHydrating, user, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
}
