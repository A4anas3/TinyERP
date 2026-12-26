import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { resolvePrimaryRole } from '@/permissions/permissions';
import {
  clearTokens,
  getRefreshToken,
  getSessionEpoch,
  registerSessionCallbacks,
  setDevAccessToken,
  setTokens,
} from '@/services/api';
import { authService } from '@/services/auth';
import { AppError } from '@/types/api';
import type { AuthUserResponse, CurrentUser, TokenResponse } from '@/types/auth';

export type SessionStatus =
  | 'anonymous'
  | 'loading'
  | 'authenticated'
  | 'missing_school_role'
  | 'identity_error';

interface AuthContextValue {
  status: SessionStatus;
  user: CurrentUser | null;
  authProfile: AuthUserResponse | null;
  sessionNotice: string | null;
  isDevManualToken: boolean;
  login: (email: string, password: string) => Promise<CurrentUser | null>;
  loginWithGoogle: (idToken: string) => Promise<CurrentUser | null>;
  loginWithDevToken: (jwt: string) => Promise<CurrentUser | null>;
  logout: () => Promise<void>;
  recheckIdentity: () => Promise<CurrentUser | null>;
  clearSessionNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>('anonymous');
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [authProfile, setAuthProfile] = useState<AuthUserResponse | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [isDevManualToken, setIsDevManualToken] = useState(false);
  const logoutInFlightRef = useRef(false);

  const resetLocalSession = useCallback(
    (notice?: string) => {
      clearTokens();
      void queryClient.cancelQueries();
      queryClient.clear();
      setUser(null);
      setAuthProfile(null);
      setIsDevManualToken(false);
      setStatus('anonymous');
      setSessionNotice(notice ?? null);
    },
    [queryClient],
  );

  const loadSchoolIdentity = useCallback(
    async (options?: { skipAuthProfile?: boolean; silent?: boolean }): Promise<CurrentUser | null> => {
      const epoch = getSessionEpoch();
      const silent = options?.silent ?? false;
      if (!silent) {
        setStatus('loading');
        setSessionNotice(null);
      }

      try {
        const identity = await authService.schoolIdentity();
        if (epoch !== getSessionEpoch()) return null;

        const primaryRole =
          identity.role && ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'].includes(identity.role)
            ? identity.role
            : resolvePrimaryRole(identity.roles);

        if (!primaryRole) {
          setUser(null);
          setStatus('missing_school_role');
          return null;
        }

        const normalizedUser: CurrentUser = {
          authUserId: identity.authUserId,
          email: identity.email,
          role: primaryRole,
          roles: identity.roles?.length ? identity.roles : [primaryRole],
        };

        setUser(normalizedUser);
        setStatus('authenticated');

        if (!options?.skipAuthProfile) {
          try {
            const profile = await authService.me();
            if (epoch === getSessionEpoch()) {
              setAuthProfile(profile);
            }
          } catch {
            // Non-blocking: school identity already succeeded
          }
        }

        return normalizedUser;
      } catch (err) {
        if (epoch !== getSessionEpoch()) return null;

        if (err instanceof AppError && (err.status === 401 || err.status === 403)) {
          // Auth account may be valid but lacks a school role — do NOT trigger refresh loop!
          if (!options?.skipAuthProfile) {
            try {
              const profile = await authService.me();
              if (epoch === getSessionEpoch()) {
                setAuthProfile(profile);
              }
            } catch {
              // Ignore
            }
          }
          setUser(null);
          setStatus('missing_school_role');
          setSessionNotice(
            err.message || 'Your account does not have an assigned FirstGear school role yet.',
          );
          return null;
        }

        if (silent) {
          return null;
        }

        setUser(null);
        setStatus('identity_error');
        setSessionNotice(
          err instanceof Error
            ? err.message
            : 'Unable to verify your FirstGear school identity right now.',
        );
        return null;
      }
    },
    [],
  );

  const finalizeTokenLogin = useCallback(
    async (tokens: TokenResponse): Promise<CurrentUser | null> => {
      queryClient.clear();
      setIsDevManualToken(false);
      setTokens(tokens, { isDevManualToken: false });
      return loadSchoolIdentity({ skipAuthProfile: false });
    },
    [loadSchoolIdentity, queryClient],
  );

  const login = useCallback(
    async (email: string, password: string): Promise<CurrentUser | null> => {
      const tokens = await authService.login({ email, password });
      return finalizeTokenLogin(tokens);
    },
    [finalizeTokenLogin],
  );

  const loginWithGoogle = useCallback(
    async (idToken: string): Promise<CurrentUser | null> => {
      const tokens = await authService.googleLogin({ idToken });
      return finalizeTokenLogin(tokens);
    },
    [finalizeTokenLogin],
  );

  const loginWithDevToken = useCallback(
    async (rawJwt: string): Promise<CurrentUser | null> => {
      if (!import.meta.env.DEV) {
        throw new Error('Development test token sign-in is disabled in production.');
      }
      const cleaned = rawJwt.trim().replace(/^Bearer\s+/i, '');
      if (!cleaned) {
        throw new Error('Please paste a valid JWT.');
      }
      queryClient.clear();
      setAuthProfile(null);
      setIsDevManualToken(true);
      setDevAccessToken(cleaned);
      return loadSchoolIdentity({ skipAuthProfile: true });
    },
    [loadSchoolIdentity, queryClient],
  );

  const logout = useCallback(async () => {
    if (logoutInFlightRef.current) return;
    logoutInFlightRef.current = true;
    const latestRefresh = getRefreshToken();
    try {
      if (latestRefresh) {
        await authService.logout(latestRefresh);
      }
    } catch {
      // Always clear local state even if revoke fails
    } finally {
      resetLocalSession();
      logoutInFlightRef.current = false;
    }
  }, [resetLocalSession]);

  const recheckIdentity = useCallback(async (): Promise<CurrentUser | null> => {
    return loadSchoolIdentity({ skipAuthProfile: isDevManualToken });
  }, [isDevManualToken, loadSchoolIdentity]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  useEffect(() => {
    return registerSessionCallbacks({
      onForceLogout: (reason) => resetLocalSession(reason),
      onIdentityRecheck: async () => {
        await loadSchoolIdentity({ skipAuthProfile: true, silent: true });
      },
    });
  }, [loadSchoolIdentity, resetLocalSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      authProfile,
      sessionNotice,
      isDevManualToken,
      login,
      loginWithGoogle,
      loginWithDevToken,
      logout,
      recheckIdentity,
      clearSessionNotice,
    }),
    [
      status,
      user,
      authProfile,
      sessionNotice,
      isDevManualToken,
      login,
      loginWithGoogle,
      loginWithDevToken,
      logout,
      recheckIdentity,
      clearSessionNotice,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
