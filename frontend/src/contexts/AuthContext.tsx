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
import type { Session } from '@supabase/supabase-js';
import {
  apiFetch,
  clearStoredSession,
  getStoredToken,
  readStoredJson,
  setStoredSession,
} from '@/lib/api';
import {
  fetchSupabaseConfig,
  getCanonicalRedirectUrl,
  getSupabaseBrowserClient,
  type SupabaseRuntimeConfig,
} from '@/lib/supabase';

export interface AuthUser {
  id: string;
  email: string;
  fullName?: string;
  full_name?: string;
  phone?: string | null;
  jobTitle?: string;
  job_title?: string;
  role: string;
  org_role?: string;
  org_id?: string;
  is_verified?: number;
  approval_status?: string;
}

export interface AuthOrg {
  id: string;
  name: string;
  plan?: string;
  included_interviews?: number;
  website?: string;
  industry?: string;
  company_size?: string;
  discovery_source?: string | null;
  country?: string;
}

interface AuthSyncResponse {
  success: boolean;
  token: string;
  user: AuthUser;
  org: AuthOrg;
}

interface AuthContextValue {
  user: AuthUser | null;
  org: AuthOrg | null;
  token: string | null;
  supabaseConfig: SupabaseRuntimeConfig | null;
  supabaseSession: Session | null;
  isAuthenticated: boolean;
  loading: boolean;
  syncSupabaseAccessToken: (accessToken: string, companyName?: string) => Promise<AuthSyncResponse>;
  signInWithSupabasePassword: (
    email: string,
    password: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  signUpWithSupabasePassword: (payload: {
    email: string;
    password: string;
    fullName: string;
    companyName: string;
  }) => Promise<{ ok: true; needsEmailConfirm?: boolean } | { ok: false; error: string }>;
  signInWithOAuth: (provider: 'google' | 'github') => Promise<void>;
  sendMagicLink: (
    email: string,
    captchaPayload?: Record<string, string>,
  ) => Promise<{ success: boolean; message: string }>;
  completeBackendSession: (token: string, user: AuthUser, org: AuthOrg) => void;
  refreshMe: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<AuthUser | null>(() => readStoredJson<AuthUser>('user'));
  const [org, setOrg] = useState<AuthOrg | null>(() => readStoredJson<AuthOrg>('org'));
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseRuntimeConfig | null>(null);
  const [supabaseSession, setSupabaseSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const completeBackendSession = useCallback(
    (nextToken: string, nextUser: AuthUser, nextOrg: AuthOrg) => {
      setToken(nextToken);
      setUser(nextUser);
      setOrg(nextOrg);
      setStoredSession(nextToken, nextUser, nextOrg);
    },
    [],
  );

  const syncInFlightRef = useRef<{
    token: string;
    promise: Promise<AuthSyncResponse>;
  } | null>(null);

  const syncSupabaseAccessToken = useCallback(
    async (accessToken: string, companyName?: string) => {
      if (syncInFlightRef.current && syncInFlightRef.current.token === accessToken) {
        return syncInFlightRef.current.promise;
      }
      const promise = apiFetch<AuthSyncResponse>('/api/auth/supabase/sync', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ accessToken, companyName }),
      })
        .then((synced) => {
          completeBackendSession(synced.token, synced.user, synced.org);
          return synced;
        })
        .finally(() => {
          if (syncInFlightRef.current?.token === accessToken) {
            syncInFlightRef.current = null;
          }
        });
      syncInFlightRef.current = { token: accessToken, promise };
      return promise;
    },
    [completeBackendSession],
  );

  const refreshMe = useCallback(async () => {
    const activeToken = getStoredToken();
    if (!activeToken) return;
    const data = await apiFetch<{ user: AuthUser; org: AuthOrg }>('/auth/me', {
      tokenOverride: activeToken,
    });
    if (data?.user) {
      setUser(data.user);
      setOrg(data.org);
      setStoredSession(activeToken, data.user, data.org);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe: () => void } | null = null;

    async function bootstrap() {
      try {
        const { client, config } = await getSupabaseBrowserClient();
        if (!mounted) return;
        setSupabaseConfig(config);

        const existingToken = getStoredToken();
        if (existingToken) {
          try {
            const me = await apiFetch<{ user: AuthUser; org: AuthOrg }>('/auth/me', {
              tokenOverride: existingToken,
            });
            if (mounted && me?.user) {
              setToken(existingToken);
              setUser(me.user);
              setOrg(me.org);
              setStoredSession(existingToken, me.user, me.org);
            }
          } catch {
            if (mounted) {
              clearStoredSession();
              setToken(null);
              setUser(null);
              setOrg(null);
            }
          }
        }

        if (client) {
          const { data: sessionRes } = await client.auth.getSession();
          if (mounted && sessionRes?.session) {
            setSupabaseSession(sessionRes.session);
            if (!getStoredToken() && sessionRes.session.access_token) {
              try {
                await syncSupabaseAccessToken(sessionRes.session.access_token);
              } catch {
                // Non-fatal if session already expired
              }
            }
          }

          const { data: listener } = client.auth.onAuthStateChange(async (event, session) => {
            if (!mounted) return;
            setSupabaseSession(session);
            if (
              (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') &&
              session?.access_token
            ) {
              try {
                await syncSupabaseAccessToken(session.access_token);
              } catch {
                // Ignore background sync failure until explicit UI sign in
              }
            } else if (event === 'SIGNED_OUT') {
              clearStoredSession();
              setToken(null);
              setUser(null);
              setOrg(null);
            }
          });
          subscription = listener.subscription;
        }
      } catch {
        // Ignore network init issues on initial render
      } finally {
        if (mounted) setLoading(false);
      }
    }

    bootstrap();

    const handleUnauthorized = () => {
      clearStoredSession();
      setToken(null);
      setUser(null);
      setOrg(null);
    };
    window.addEventListener('roundone:unauthorized', handleUnauthorized);

    return () => {
      mounted = false;
      subscription?.unsubscribe();
      window.removeEventListener('roundone:unauthorized', handleUnauthorized);
    };
  }, [syncSupabaseAccessToken]);

  const signInWithSupabasePassword = useCallback(
    async (
      email: string,
      password: string,
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const { client } = await getSupabaseBrowserClient();
      if (!client) {
        return { ok: false, error: 'Supabase authentication is not configured.' };
      }
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error || !data?.session?.access_token) {
        return { ok: false, error: error?.message || 'Supabase sign-in failed.' };
      }
      await syncSupabaseAccessToken(data.session.access_token);
      return { ok: true };
    },
    [syncSupabaseAccessToken],
  );

  const signUpWithSupabasePassword = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      companyName: string;
    }): Promise<{ ok: true; needsEmailConfirm?: boolean } | { ok: false; error: string }> => {
      const { client, config } = await getSupabaseBrowserClient();
      if (!client) {
        return { ok: false, error: 'Supabase authentication is not configured.' };
      }
      const { data, error } = await client.auth.signUp({
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        options: {
          emailRedirectTo: getCanonicalRedirectUrl('/auth/callback', config),
          data: {
            full_name: payload.fullName.trim(),
            company_name: payload.companyName.trim(),
          },
        },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      if (data?.session?.access_token) {
        await syncSupabaseAccessToken(data.session.access_token, payload.companyName.trim());
        return { ok: true, needsEmailConfirm: false };
      }
      return { ok: true, needsEmailConfirm: true };
    },
    [syncSupabaseAccessToken],
  );

  const signInWithOAuth = useCallback(async (provider: 'google' | 'github') => {
    const { client, config } = await getSupabaseBrowserClient();
    if (!client) {
      throw new Error('Supabase OAuth client is unavailable on this server.');
    }
    const redirectTo = getCanonicalRedirectUrl('/auth/callback', config);
    const { error } = await client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
      },
    });
    if (error) throw error;
  }, []);

  const sendMagicLink = useCallback(
    async (email: string, captchaPayload: Record<string, string> = {}) => {
      const cfg = supabaseConfig || (await fetchSupabaseConfig());
      const redirectTo = getCanonicalRedirectUrl('/auth/callback', cfg);
      return apiFetch<{ success: boolean; message: string }>('/api/auth/supabase/magic-link', {
        method: 'POST',
        skipAuth: true,
        headers: { 'X-Captcha-Ui': '1' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          redirectTo,
          ...captchaPayload,
        }),
      });
    },
    [supabaseConfig],
  );

  const signOut = useCallback(async () => {
    const { client } = await getSupabaseBrowserClient();
    if (client) {
      await client.auth.signOut().catch(() => {});
    }
    clearStoredSession();
    setSupabaseSession(null);
    setToken(null);
    setUser(null);
    setOrg(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      org,
      token,
      supabaseConfig,
      supabaseSession,
      isAuthenticated: Boolean(token && user),
      loading,
      syncSupabaseAccessToken,
      signInWithSupabasePassword,
      signUpWithSupabasePassword,
      signInWithOAuth,
      sendMagicLink,
      completeBackendSession,
      refreshMe,
      signOut,
    }),
    [
      user,
      org,
      token,
      supabaseConfig,
      supabaseSession,
      loading,
      syncSupabaseAccessToken,
      signInWithSupabasePassword,
      signUpWithSupabasePassword,
      signInWithOAuth,
      sendMagicLink,
      completeBackendSession,
      refreshMe,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
