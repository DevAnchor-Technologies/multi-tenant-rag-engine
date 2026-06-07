import React, { createContext, useContext, useEffect } from "react";
import { useAuth } from "@clerk/react";
import { setAuthTokenGetter, useGetMeCompany, getGetMeCompanyQueryKey } from "@workspace/api-client-react";
import { Role } from "../constants";

interface AuthContextType {
  role: Role | null;
  companyId: string | null;
  isLoading: boolean;
  error: Error | null;
}

const AuthContext = createContext<AuthContextType>({
  role: null,
  companyId: null,
  isLoading: true,
  error: null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { isSignedIn, getToken, isLoaded } = useAuth();
  
  useEffect(() => {
    setAuthTokenGetter(() => getToken());
  }, [getToken]);

  const { data: companyContext, isLoading: isLoadingCompany, error } = useGetMeCompany({
    query: {
      enabled: isLoaded && !!isSignedIn,
      retry: false,
      queryKey: getGetMeCompanyQueryKey(),
    }
  });

  const value = {
    role: (companyContext?.role as Role) || null,
    companyId: companyContext?.company_id || null,
    isLoading: !isLoaded || (isSignedIn && isLoadingCompany),
    error: error as Error | null,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAppAuth = () => useContext(AuthContext);
