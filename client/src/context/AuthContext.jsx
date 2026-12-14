import { useCallback, useEffect, useState } from "react";
import { apiRequest, jsonBody } from "../lib/api";
import AuthContext from "./authContext";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest("/auth/me")
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      })
      .catch((error) => {
        if (active && error.status !== 401) console.error("Could not restore the sign-in session:", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (credentials) => {
    const result = await apiRequest("/auth/login", {
      method: "POST",
      body: jsonBody(credentials),
    });
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async (details) => {
    const result = await apiRequest("/auth/register", {
      method: "POST",
      body: jsonBody(details),
    });
    setUser(result.user);
    return result.user;
  }, []);

  const signOut = useCallback(async () => {
    await apiRequest("/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (profile) => {
    const result = await apiRequest("/auth/profile", {
      method: "PATCH",
      body: jsonBody(profile),
    });
    setUser(result.user);
    return result.user;
  }, []);

  const changePassword = useCallback((passwords) => apiRequest("/auth/password", {
    method: "POST",
    body: jsonBody(passwords),
  }), []);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, register, signOut, updateProfile, changePassword }}>
      {children}
    </AuthContext.Provider>
  );
}
