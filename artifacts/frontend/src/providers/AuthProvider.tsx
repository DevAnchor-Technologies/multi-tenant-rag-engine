import React, { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { setAuthTokenGetter, useGetMeCompany, getGetMeCompanyQueryKey } from "@workspace/api-client-react";
import { Role } from "../constants";

interface AuthContextType {
  role: Role | null;
  companyId: string | null;
  isLoading: boolean;
  error: Error | null;
  isClerk: boolean;
  userEmail: string | null;
}

const AuthContext = createContext<AuthContextType>({
  role: null,
  companyId: null,
  isLoading: true,
  error: null,
  isClerk: false,
  userEmail: null,
});

function getEmailToken() {
  return localStorage.getItem("dq_token");
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { isSignedIn, getToken, isLoaded } = useAuth();
  const [emailToken, setEmailToken] = useState<string | null>(getEmailToken());

  useEffect(() => {
    const handler = () => setEmailToken(getEmailToken());
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  useEffect(() => {
    setAuthTokenGetter(() => {
      const et = getEmailToken();
      if (et) return Promise.resolve(et);
      return getToken();
    });
  }, [getToken]);

  const isClerkLoggedIn = isLoaded && !!isSignedIn;
  const isEmailLoggedIn = !!emailToken;

  const { data: companyContext, isLoading: isLoadingCompany, error } = useGetMeCompany({
    query: {
      enabled: isClerkLoggedIn || isEmailLoggedIn,
      retry: false,
      queryKey: getGetMeCompanyQueryKey(),
    }
  });

  const value = {
    role: (companyContext?.role as Role) || null,
    companyId: companyContext?.company_id || null,
    isLoading: !isLoaded || ((isClerkLoggedIn || isEmailLoggedIn) && isLoadingCompany),
    error: error as Error | null,
    isClerk: isClerkLoggedIn,
    userEmail: companyContext?.email || null,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAppAuth = () => useContext(AuthContext);

export function signOutEmail() {
  localStorage.removeItem("dq_token");
  localStorage.removeItem("dq_user");
  window.dispatchEvent(new StorageEvent("storage"));
  window.location.href = "/";
}
