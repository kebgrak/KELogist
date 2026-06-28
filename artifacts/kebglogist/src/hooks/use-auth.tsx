import React, { createContext, useContext, useState } from "react";
import { useLocation } from "wouter";

export interface AuthUser {
  id: string;
  username: string;
  role: string;
}

interface AuthContextType {
  token: string | null;
  user: AuthUser | null;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function loadUser(): AuthUser | null {
  try {
    const str = localStorage.getItem("kebg_user");
    if (!str) return null;
    const u = JSON.parse(str) as AuthUser;
    if (!u.role) u.role = u.username;
    return u;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("kebg_token"));
  const [user, setUser] = useState<AuthUser | null>(loadUser);
  const [, setLocation] = useLocation();

  const login = (newToken: string, newUser: AuthUser) => {
    const u: AuthUser = { ...newUser, role: newUser.role || newUser.username };
    setToken(newToken);
    setUser(u);
    localStorage.setItem("kebg_token", newToken);
    localStorage.setItem("kebg_user", JSON.stringify(u));
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem("kebg_token");
    localStorage.removeItem("kebg_user");
    setLocation("/login");
  };

  return (
    <AuthContext.Provider value={{ token, user, login, logout, isAuthenticated: !!token }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
