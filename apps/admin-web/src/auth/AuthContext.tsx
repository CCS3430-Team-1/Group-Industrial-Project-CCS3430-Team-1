import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  authApi,
  AuthApiError,
  type AuthClient,
  type LoginCredentials,
  type StaffUser,
} from "../api/auth";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  user: StaffUser | null;
  status: AuthStatus;
  sessionError: string | null;
  signedOut: boolean;
  login: (credentials: LoginCredentials) => Promise<StaffUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<StaffUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
  client?: AuthClient;
  /** Optional preloaded user (primarily useful in unit tests). */
  initialUser?: StaffUser | null;
}

export function AuthProvider({ children, client = authApi, initialUser }: AuthProviderProps) {
  const hasInitialUser = initialUser !== undefined;
  const [user, setUser] = useState<StaffUser | null>(initialUser ?? null);
  const [status, setStatus] = useState<AuthStatus>(
    hasInitialUser ? (initialUser ? "authenticated" : "unauthenticated") : "loading",
  );
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  const fetchAndApplySession = useCallback(
    async (signal?: AbortSignal): Promise<StaffUser | null> => {
      try {
        const currentUser = await client.getCurrentUser(signal);
        if (signal?.aborted) return null;
        setUser(currentUser);
        setStatus(currentUser ? "authenticated" : "unauthenticated");
        setSessionError(null);
        return currentUser;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return null;
        }
        setUser(null);
        setStatus("unauthenticated");
        setSessionError(
          err instanceof AuthApiError
            ? err.message
            : "Unable to verify your session. Please sign in again.",
        );
        return null;
      }
    },
    [client],
  );

  useEffect(() => {
    if (hasInitialUser) return;
    const controller = new AbortController();
    client
      .getCurrentUser(controller.signal)
      .then((currentUser) => {
        if (controller.signal.aborted) return;
        setUser(currentUser);
        setStatus(currentUser ? "authenticated" : "unauthenticated");
        setSessionError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (controller.signal.aborted) return;
        setUser(null);
        setStatus("unauthenticated");
        setSessionError(
          err instanceof AuthApiError
            ? err.message
            : "Unable to verify your session. Please sign in again.",
        );
      });
    return () => {
      controller.abort();
    };
  }, [client, hasInitialUser]);

  const login = useCallback(
    async (credentials: LoginCredentials): Promise<StaffUser> => {
      const authenticatedUser = await client.login(credentials);
      setSessionError(null);
      setSignedOut(false);
      setUser(authenticatedUser);
      setStatus("authenticated");
      return authenticatedUser;
    },
    [client],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await client.logout();
    } finally {
      setUser(null);
      setStatus("unauthenticated");
      setSessionError(null);
      setSignedOut(true);
    }
  }, [client]);

  const refreshSession = useCallback(() => {
    setStatus("loading");
    setSessionError(null);
    setSignedOut(false);
    return fetchAndApplySession();
  }, [fetchAndApplySession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      sessionError,
      signedOut,
      login,
      logout,
      refreshSession,
    }),
    [user, status, sessionError, signedOut, login, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}
