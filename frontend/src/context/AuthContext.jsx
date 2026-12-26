import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { resolvePrimaryRole } from '@/permissions/permissions';
import {
  clearTokens,
  getRefreshToken,
  getSessionEpoch,
  refreshSessionOnce,
  registerSessionCallbacks,
  setDevAccessToken,
  setTokens,
} from '@/services/api';
import { authService } from '@/services/auth';
import { AppError } from '@/types/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(() => getRefreshToken() ? 'loading' : 'anonymous');
  const [user, setUser] = useState(null);
  const [authProfile, setAuthProfile] = useState(null);
  const [sessionNotice, setSessionNotice] = useState(null);
  const [isDevManualToken, setIsDevManualToken] = useState(false);
  const logoutInFlightRef = useRef(false);

  const resetLocalSession = useCallback(
    (notice) => {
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
    async (options) => {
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

        const normalizedUser = {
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
          let confirmedProfile = null;
          if (!options?.skipAuthProfile) {
            try {
              const profile = await authService.me();
              confirmedProfile = profile;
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
            confirmedProfile
              ? 'Your account is waiting for an administrator to assign a school role (OWNER, STAFF, INSTRUCTOR, LEARNER, or PARENT). Once assigned, click Recheck access.'
              : err.message || 'Your account does not have an assigned FirstGear school role yet.',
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
    async (tokens) => {
      queryClient.clear();
      setIsDevManualToken(false);
      setTokens(tokens, { isDevManualToken: false });
      return loadSchoolIdentity({ skipAuthProfile: false });
    },
    [loadSchoolIdentity, queryClient],
  );

  const login = useCallback(
    async (email, password) => {
      const tokens = await authService.login({ email, password });
      return finalizeTokenLogin(tokens);
    },
    [finalizeTokenLogin],
  );

  const loginWithGoogle = useCallback(
    async (idToken) => {
      const tokens = await authService.googleLogin({ idToken });
      return finalizeTokenLogin(tokens);
    },
    [finalizeTokenLogin],
  );

  const loginWithDevToken = useCallback(
    async (rawJwt) => {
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

  const recheckIdentity = useCallback(async () => {
    if (!isDevManualToken && getRefreshToken()) {
      const epoch = getSessionEpoch();
      const refreshed = await refreshSessionOnce({ recheckIdentity: false });
      if (epoch !== getSessionEpoch()) return null;
      if (!refreshed) {
        resetLocalSession('Unable to restore your session. Please sign in again.');
        return null;
      }
    }
    return loadSchoolIdentity({ skipAuthProfile: isDevManualToken });
  }, [isDevManualToken, loadSchoolIdentity, resetLocalSession]);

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

  useEffect(() => {
    if (!getRefreshToken()) return;
    let active = true;
    const epoch = getSessionEpoch();
    void refreshSessionOnce({ recheckIdentity: false }).then((ok) => {
      if (!active || epoch !== getSessionEpoch()) return;
      if (ok) void loadSchoolIdentity();
      else resetLocalSession('Unable to restore your session. Please sign in again.');
    });
    return () => { active = false; };
  }, [loadSchoolIdentity, resetLocalSession]);

  const value = useMemo(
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
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
