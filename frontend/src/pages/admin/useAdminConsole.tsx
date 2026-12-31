import { registerDevice, deviceRequest } from '@/lib/devices';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import type { CmsPageRow, CmsResourceRow } from '@/components/admin/cmsPresets';
import {
  fetchSupabaseConfig,
  getCanonicalRedirectUrl,
  getSupabaseBrowserClient,
  type SupabaseRuntimeConfig,
} from '@/lib/supabase';
import { useTheme } from '@/hooks/useTheme';
import {
  readAdminToken,
  readAdminUser,
  ADMIN_TOKEN_KEY,
  ADMIN_USER_KEY,
  ADMIN_PROFILE_KEY,
} from './session';
import {
  type AdminUser,
  type AuthMode,
  type AdminTab,
  type AdminStatsPayload,
  type ActivityItem,
  type PlatformUserRow,
  type BillingOrderRow,
  type CouponRow,
  type DiagnosticsPayload,
  type AdminSettingsPayload,
} from './types';

export function useAdminConsole() {
  const { isDark, toggleTheme } = useTheme();
  const [adminToken, setAdminToken] = useState<string | null>(() => readAdminToken());
  const [adminUser, setAdminUser] = useState<AdminUser | null>(() => readAdminUser());

  // Auth form state
  const [openIncidents] = useState(
    () =>
      location.hash === '#incidents' ||
      new URLSearchParams(location.search).get('tab') === 'incidents',
  );
  const [inviteToken, setInviteToken] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get('invite') || '',
  );
  const [authMode, setAuthMode] = useState<AuthMode>(inviteToken ? 'register' : 'provider');
  const [teamRevision, refreshTeam] = useState(0);
  useEffect(() => {
    if (location.hash === '#incidents' || new URLSearchParams(location.hash.slice(1)).has('invite'))
      history.replaceState(history.state, '', location.pathname + location.search);
  }, []);
  const [authStep, setAuthStep] = useState<'request' | 'verify'>('request');
  const [authName, setAuthName] = useState('');
  const [authAdminId, setAuthAdminId] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authOtp, setAuthOtp] = useState('');
  const [authOtpToken, setAuthOtpToken] = useState('');
  const [authHint, setAuthHint] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Provider (Supabase Auth) sign-in state
  const [supabaseRuntime, setSupabaseRuntime] = useState<SupabaseRuntimeConfig | null>(null);
  const [providerEmail, setProviderEmail] = useState('');
  const [providerPassword, setProviderPassword] = useState('');
  const [providerBusy, setProviderBusy] = useState(false);
  const [providerNotice, setProviderNotice] = useState('');
  const [providerError, setProviderError] = useState('');
  // Console state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [statsData, setStatsData] = useState<AdminStatsPayload['stats'] | null>(null);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [users, setUsers] = useState<PlatformUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [creditAdjustMap, setCreditAdjustMap] = useState<Record<string, string>>({});

  const [orders, setOrders] = useState<BillingOrderRow[]>([]);
  const [orderStats, setOrderStats] = useState({
    totalRevenue: 0,
    paidOrders: 0,
    pendingOrders: 0,
  });
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponPct, setNewCouponPct] = useState('25');

  const [resources, setResources] = useState<CmsResourceRow[]>([]);
  const [mainPages, setMainPages] = useState<import('@/lib/mainPages').MainCollection>({
    live: {},
    drafts: {},
  });
  const [pages, setPages] = useState<CmsPageRow[]>([]);

  const [diagnostics, setDiagnostics] = useState<DiagnosticsPayload | null>(null);
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('');

  const [challenge, setChallenge] = useState<{ token: string; owner: boolean } | null>(null);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const suppressExchange = useRef(false);
  const clearAdminSession = useCallback(() => {
    suppressExchange.current = true;
    setAuthMode(supabaseRuntime?.isConfigured === false ? 'login' : 'provider');
    setAuthStep('request');
    setAuthHint('');
    setAuthError('');
    setProviderNotice('');
    setProviderError('');
    setProviderPassword('');
    setInviteToken('');
    setAuthPassword('');
    setAuthOtp('');
    setAuthOtpToken('');
    setAuthEmail('');
    setProviderEmail('');
    setAuthName('');
    setAuthAdminId('');
    setChallenge(null);
    setVerifiedToken(null);
    setAdminToken(null);
    setAdminUser(null);
    // A different tab may have completed a newer sign-in during this request.
    const stored = readAdminToken();
    if (stored && stored !== adminToken) return;
    if (stored) void deviceRequest(stored, 'DELETE').catch(() => {});
    try {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      localStorage.removeItem(ADMIN_USER_KEY);
      sessionStorage.removeItem(ADMIN_PROFILE_KEY);
    } catch {
      // Ignore storage error
    }
    // Provider sessions live in Supabase's own storage. Without this, the bootstrap
    // effect would exchange the still-valid session and sign the admin straight back in.
    void getSupabaseBrowserClient(false, true)
      .then(({ client }) => client?.auth.signOut({ scope: 'local' }))
      .catch(() => {});
  }, [supabaseRuntime?.isConfigured, adminToken]);

  useEffect(() => {
    if (!adminToken) return;
    let active = true;
    const denied = (event: Event) => {
      if ((event as CustomEvent).detail !== adminToken) return;
      clearAdminSession();
      setAuthError(
        'This admin session ended. It may have expired or been replaced by a newer sign-in.',
      );
    };
    window.addEventListener('roundone:admin-denied', denied);
    apiFetch<{ user: AdminUser; pending?: boolean; owner?: boolean }>('/api/admin/auth/me', {
      tokenOverride: adminToken,
      signal: AbortSignal.timeout(12000),
    })
      .then(({ user, pending, owner }) => {
        if (!active) return;
        if (pending) {
          setChallenge({ token: adminToken, owner: !!owner });
          return;
        }
        setTab(
          new URLSearchParams(location.search).get('tab') === 'tree'
            ? 'tree'
            : user.permission === 'owner'
              ? openIncidents
                ? 'incidents'
                : 'overview'
              : 'cms',
        );
        if (user?.role !== 'superadmin') throw new Error('Invalid administrator session.');
        setAdminUser(user);
        setVerifiedToken(adminToken);
      })
      .catch((error) => {
        if (!active) return;
        clearAdminSession();
        setAuthError(
          error instanceof Error ? error.message : 'Could not verify administrator access.',
        );
      });
    return () => {
      active = false;
      window.removeEventListener('roundone:admin-denied', denied);
    };
  }, [adminToken, clearAdminSession, openIncidents]);

  useEffect(() => {
    if (!adminToken || verifiedToken !== adminToken) return;
    let checking = false;
    const checkSession = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        // apiFetch dispatches admin-denied for a revoked or expired token.
        await apiFetch('/api/admin/auth/me', {
          tokenOverride: adminToken,
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        // Retry on the next poll if the network or server is unavailable.
      } finally {
        checking = false;
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (
        (event.key === ADMIN_TOKEN_KEY || event.key === null) &&
        readAdminToken() !== adminToken
      ) {
        clearAdminSession();
        setAuthError('Your admin session changed in another tab. Reload to check access.');
      }
    };
    const timer = window.setInterval(checkSession, 20000);
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', checkSession);
    document.addEventListener('visibilitychange', checkSession);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', checkSession);
      document.removeEventListener('visibilitychange', checkSession);
    };
  }, [adminToken, verifiedToken, clearAdminSession]);

  const persistAdminSession = useCallback(
    async (raw: string, user: AdminUser, profileToken?: string) => {
      const token = await registerDevice('admin', raw);
      setAdminToken(token);
      setAdminUser(user);
      try {
        localStorage.setItem(ADMIN_TOKEN_KEY, token);
        localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(user));
        if (profileToken) sessionStorage.setItem(ADMIN_PROFILE_KEY, profileToken);
      } catch {
        // Ignore storage error
      }
    },
    [],
  );

  const exchangeAdminSupabaseToken = useCallback(
    async (accessToken: string) => {
      const res = await apiFetch<{
        token: string;
        profileToken?: string;
        user: AdminUser;
      }>('/api/admin/auth/supabase-exchange', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ accessToken }),
      });
      await persistAdminSession(res.token, res.user, res.profileToken);
      return res.user;
    },
    [persistAdminSession],
  );

  const handleProviderOAuth = async (provider: 'google' | 'github') => {
    setProviderError('');
    setProviderNotice('');
    setProviderBusy(true);
    try {
      const { client, config } = await getSupabaseBrowserClient(false, true);
      if (!client) {
        setProviderError(
          'Supabase authentication is not configured on this server. Use Admin ID sign-in below.',
        );
        setAuthMode('login');
        return;
      }
      const { error } = await client.auth.signInWithOAuth({
        provider,
        options: { redirectTo: getCanonicalRedirectUrl('/admin', config) },
      });
      if (error) throw error;
    } catch (err) {
      setProviderError(
        err instanceof Error
          ? err.message
          : `Could not start ${provider} sign-in. Use Admin ID sign-in below.`,
      );
    } finally {
      setProviderBusy(false);
    }
  };

  const handleProviderPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setProviderError('');
    setProviderNotice('');
    setProviderBusy(true);
    try {
      const { client } = await getSupabaseBrowserClient(false, true);
      if (!client) {
        setProviderError(
          'Supabase authentication is not configured on this server. Use Admin ID sign-in below.',
        );
        return;
      }
      const { data, error } = await client.auth.signInWithPassword({
        email: providerEmail.trim().toLowerCase(),
        password: providerPassword,
      });
      if (error || !data?.session?.access_token) {
        throw new Error(error?.message || 'Supabase sign-in failed.');
      }
      await exchangeAdminSupabaseToken(data.session.access_token);
    } catch (err) {
      setProviderError(err instanceof Error ? err.message : 'Supabase sign-in failed.');
    } finally {
      setProviderBusy(false);
    }
  };

  const handleProviderMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setProviderError('');
    setProviderNotice('');
    setProviderBusy(true);
    try {
      const result = await apiFetch<{ message: string }>('/api/admin/auth/email-link', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email: providerEmail.trim().toLowerCase() }),
        signal: AbortSignal.timeout(25000),
      });
      setProviderNotice(result.message);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setProviderError('Too many email requests. Please wait before requesting another link.');
      } else {
        setProviderError(
          'We couldn’t send the link. Try your password or another sign-in method. Your admin access code is still required.',
        );
      }
    } finally {
      setProviderBusy(false);
    }
  };

  // Provider session bootstrap: load the public Supabase runtime config and exchange an
  // existing provider session for an admin session (covers OAuth redirects back to /admin).
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    async function bootstrapProviderSession() {
      try {
        const config = await fetchSupabaseConfig();
        if (cancelled) return;
        setSupabaseRuntime(config);

        if (!config.isConfigured) {
          setAuthMode((mode) => (mode === 'provider' ? 'login' : mode));
          return;
        }
        if (adminToken || authMode === 'register') return;

        const { client } = await getSupabaseBrowserClient(false, true);
        if (!client || cancelled) return;

        const attemptExchange = async (accessToken: string) => {
          if (cancelled || adminToken || suppressExchange.current) return;
          try {
            await exchangeAdminSupabaseToken(accessToken);
          } catch (err) {
            if (cancelled) return;
            setProviderError(
              err instanceof ApiError
                ? err.message
                : 'This provider session is not authorized for the admin console.',
            );
          }
        };

        const { data: listener } = client.auth.onAuthStateChange((event, session) => {
          if (event === 'SIGNED_IN' && session?.access_token) {
            setTimeout(() => void attemptExchange(session.access_token), 0);
          }
        });
        unsubscribe = () => listener.subscription.unsubscribe();

        const { data } = await client.auth.getSession();
        const accessToken = data?.session?.access_token;
        if (accessToken) await attemptExchange(accessToken);
      } catch {
        // Provider sign-in stays available; the fallback paths do not depend on it.
      }
    }

    void bootstrapProviderSession();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [adminToken, authMode, exchangeAdminSupabaseToken]);

  const loadConsoleTab = useCallback(
    async (activeTab: AdminTab, tok: string) => {
      setLoadingData(true);
      setNotice(null);
      try {
        if (activeTab === 'team') refreshTeam((n) => n + 1);
        else if (activeTab === 'overview') {
          const [sRes, aRes] = await Promise.all([
            apiFetch<AdminStatsPayload>('/api/admin/stats', { tokenOverride: tok }),
            apiFetch<{ activities?: ActivityItem[] }>('/api/admin/activities?limit=25', {
              tokenOverride: tok,
            }),
          ]);
          setStatsData(sRes.stats);
          setActivities(aRes.activities || []);
        } else if (activeTab === 'users') {
          const uRes = await apiFetch<{ users?: PlatformUserRow[] }>('/api/admin/users', {
            tokenOverride: tok,
          });
          setUsers(uRes.users || []);
        } else if (activeTab === 'billing') {
          const [oRes, cRes] = await Promise.all([
            apiFetch<{
              orders?: BillingOrderRow[];
              stats?: { totalRevenue: number; paidOrders: number; pendingOrders: number };
            }>('/api/admin/orders', { tokenOverride: tok }),
            apiFetch<{ coupons?: CouponRow[] }>('/api/admin/coupons', { tokenOverride: tok }),
          ]);
          setOrders(oRes.orders || []);
          if (oRes.stats) setOrderStats(oRes.stats);
          setCoupons(cRes.coupons || []);
        } else if (activeTab === 'cms') {
          const [rRes, pRes] = await Promise.all([
            apiFetch<{ resources?: CmsResourceRow[] }>('/api/admin/resources', {
              tokenOverride: tok,
            }),
            apiFetch<{
              pages?: CmsPageRow[];
              mainPages?: import('@/lib/mainPages').MainCollection;
            }>('/api/admin/pages', { tokenOverride: tok }),
          ]);
          setResources(rRes.resources || []);
          setMainPages(pRes.mainPages ?? { live: {}, drafts: {} });
          setPages(pRes.pages || []);
        } else if (activeTab === 'system') {
          const [dRes, sRes] = await Promise.all([
            apiFetch<DiagnosticsPayload>('/api/admin/server/diagnostics', {
              tokenOverride: tok,
            }),
            apiFetch<AdminSettingsPayload>('/api/admin/settings', { tokenOverride: tok }),
          ]);
          setDiagnostics(dRes);
          setSettingsMap(sRes.settings || {});
          setSupabaseConfigured(Boolean(sRes.supabaseStatus?.isConfigured));
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearAdminSession();
        } else {
          setNotice({
            kind: 'err',
            text: err instanceof ApiError ? err.message : 'Failed to load admin data.',
          });
        }
      } finally {
        setLoadingData(false);
      }
    },
    [clearAdminSession],
  );

  useEffect(() => {
    if (adminToken && verifiedToken === adminToken) {
      void loadConsoleTab(tab, adminToken);
    }
  }, [adminToken, verifiedToken, tab, loadConsoleTab]);

  // Auth Handlers
  const handleLoginRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const profileToken = sessionStorage.getItem(ADMIN_PROFILE_KEY) || undefined;
      const res = await apiFetch<{
        otpToken?: string;
        profileToken?: string;
        message?: string;
      }>('/api/admin/auth/login-request', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          name: authName.trim(),
          adminId: authAdminId.trim().toUpperCase(),
          profileToken,
        }),
      });
      setAuthOtpToken(res.otpToken || '');
      if (res.profileToken) sessionStorage.setItem(ADMIN_PROFILE_KEY, res.profileToken);
      setAuthHint(res.message || 'Enter the 6-digit verification code.');
      setAuthStep('verify');
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Login request failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const profileToken = sessionStorage.getItem(ADMIN_PROFILE_KEY) || undefined;
      const res = await apiFetch<{ token: string; profileToken?: string; user: AdminUser }>(
        '/api/admin/auth/login-verify',
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({
            adminId: authAdminId.trim().toUpperCase(),
            otp: authOtp.trim(),
            otpToken: authOtpToken,
            profileToken,
          }),
        },
      );
      await persistAdminSession(res.token, res.user, res.profileToken);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'OTP verification failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiFetch<{
        token: string;
        profileToken?: string;
        user: AdminUser;
        adminUid?: string;
      }>('/api/admin/auth/register-direct', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          inviteToken,
          fullName: authName.trim(),
          email: authEmail.trim(),
          password: authPassword,
        }),
      });
      await persistAdminSession(res.token, res.user, res.profileToken);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Registration failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiFetch<{
        token: string;
        profileToken?: string;
        user: AdminUser;
        adminUid?: string;
      }>('/api/admin/auth/register-verify', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          inviteToken,
          fullName: authName.trim(),
          email: authEmail.trim(),
          password: authPassword,
          otp: authOtp.trim(),
          otpToken: authOtpToken,
        }),
      });
      await persistAdminSession(res.token, res.user, res.profileToken);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Verification failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiFetch<{ otpToken?: string; message?: string }>(
        '/api/admin/auth/forgot-password-request',
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ email: authEmail.trim() }),
        },
      );
      setAuthOtpToken(res.otpToken || '');
      setAuthHint(res.message || 'Enter reset OTP and a new password.');
      setAuthStep('verify');
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Reset request failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      await apiFetch<{ message?: string }>('/api/admin/auth/forgot-password-verify', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          email: authEmail.trim(),
          otp: authOtp.trim(),
          newPassword: authPassword,
          otpToken: authOtpToken,
        }),
      });
      setAuthMode('login');
      setAuthStep('request');
      setAuthOtp('');
      setAuthPassword('');
      setAuthHint('Admin password updated. Enter your name and Admin ID to continue.');
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Password reset failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userStatusFilter !== 'all' && u.approval_status !== userStatusFilter) return false;
      if (!q) return true;
      return (
        u.full_name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.org_name?.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userStatusFilter]);

  const handleUserStatus = async (userId: string, status: string) => {
    if (!adminToken) return;
    try {
      const res = await apiFetch<{ message?: string }>(`/api/admin/users/${userId}/status`, {
        method: 'PUT',
        tokenOverride: adminToken,
        body: JSON.stringify({ status }),
      });
      setNotice({ kind: 'ok', text: res.message || `Updated status to ${status}.` });
      void loadConsoleTab('users', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Update failed.' });
    }
  };

  const handleAdjustCredits = async (userId: string) => {
    if (!adminToken) return;
    const delta = Number(creditAdjustMap[userId]);
    if (!Number.isSafeInteger(delta) || delta === 0) return;
    try {
      const res = await apiFetch<{ message?: string }>(`/api/admin/users/${userId}/credits`, {
        method: 'PUT',
        tokenOverride: adminToken,
        body: JSON.stringify({ creditsDelta: delta }),
      });
      setCreditAdjustMap((prev) => ({ ...prev, [userId]: '' }));
      setNotice({ kind: 'ok', text: res.message || 'Credits updated.' });
      void loadConsoleTab('users', adminToken);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Credit update failed.',
      });
    }
  };

  const handleVerifyUserEmail = async (userId: string) => {
    if (!adminToken) return;
    try {
      const res = await apiFetch<{ message?: string }>(`/api/admin/users/${userId}/verify-email`, {
        method: 'POST',
        tokenOverride: adminToken,
        body: JSON.stringify({ action: 'force_verify' }),
      });
      setNotice({ kind: 'ok', text: res.message || 'User verified.' });
      void loadConsoleTab('users', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Verify failed.' });
    }
  };

  const handleDeleteUser = async (userId: string, email: string) => {
    if (!adminToken || !window.confirm(`Delete account ${email}?`)) return;
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        tokenOverride: adminToken,
      });
      setNotice({ kind: 'ok', text: `Deleted ${email}.` });
      void loadConsoleTab('users', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Delete failed.' });
    }
  };

  const handleMarkOrderPaid = async (orderId: string) => {
    if (!adminToken) return;
    try {
      const res = await apiFetch<{ message?: string }>(`/api/admin/orders/${orderId}/mark-paid`, {
        method: 'POST',
        tokenOverride: adminToken,
      });
      setNotice({ kind: 'ok', text: res.message || 'Order approved and credited.' });
      void loadConsoleTab('billing', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Approval failed.' });
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !newCouponCode.trim()) return;
    try {
      await apiFetch('/api/admin/coupons', {
        method: 'POST',
        tokenOverride: adminToken,
        body: JSON.stringify({
          code: newCouponCode.trim().toUpperCase(),
          discountPercent: parseInt(newCouponPct, 10) || 20,
          maxUses: 100,
        }),
      });
      setNewCouponCode('');
      setNotice({ kind: 'ok', text: 'Coupon created cleanly.' });
      void loadConsoleTab('billing', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Coupon failed.' });
    }
  };

  const handleDeleteCoupon = async (code: string) => {
    if (!adminToken) return;
    try {
      await apiFetch(`/api/admin/coupons/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        tokenOverride: adminToken,
      });
      void loadConsoleTab('billing', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Delete failed.' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        tokenOverride: adminToken,
        body: JSON.stringify({
          settings: {
            require_admin_approval: settingsMap.require_admin_approval || '0',
            site_tagline: settingsMap.site_tagline || '',
            support_email: settingsMap.support_email || '',
          },
        }),
      });
      setNotice({ kind: 'ok', text: 'Platform settings saved.' });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Save failed.' });
    }
  };

  const runSystemAction = async (path: string, body?: unknown) => {
    if (!adminToken) return;
    try {
      const res = await apiFetch<{ message?: string }>(path, {
        method: 'POST',
        tokenOverride: adminToken,
        body: body ? JSON.stringify(body) : undefined,
      });
      setNotice({ kind: 'ok', text: res.message || 'Completed cleanly.' });
      void loadConsoleTab('system', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Action failed.' });
    }
  };

  // Unauthenticated View
  const googleEnabled = Boolean(
    supabaseRuntime?.enabledProviders?.google && supabaseRuntime?.verifiedOAuthProviders?.google,
  );
  const githubEnabled = Boolean(
    supabaseRuntime?.enabledProviders?.github && supabaseRuntime?.verifiedOAuthProviders?.github,
  );
  return {
    isOwner: adminUser?.permission === 'owner',
    adminToken,
    challenge,
    clearAdminSession,
    setChallenge,
    setAdminToken,
    verifiedToken,
    toggleTheme,
    isDark,
    authMode,
    setAuthMode,
    setAuthStep,
    setAuthError,
    setAuthHint,
    setProviderError,
    setProviderNotice,
    authHint,
    authError,
    providerNotice,
    providerError,
    supabaseRuntime,
    googleEnabled,
    githubEnabled,
    handleProviderOAuth,
    providerBusy,
    handleProviderPasswordLogin,
    providerEmail,
    setProviderEmail,
    providerPassword,
    setProviderPassword,
    handleProviderMagicLink,
    authStep,
    handleLoginRequest,
    authName,
    setAuthName,
    authAdminId,
    setAuthAdminId,
    authBusy,
    handleLoginVerify,
    authOtp,
    setAuthOtp,
    handleRegisterRequest,
    inviteToken,
    setInviteToken,
    authEmail,
    setAuthEmail,
    authPassword,
    setAuthPassword,
    handleRegisterVerify,
    handleResetRequest,
    handleResetVerify,
    adminUser,
    tab,
    refreshTeam,
    loadConsoleTab,
    loadingData,
    setTab,
    notice,
    setNotice,
    teamRevision,
    statsData,
    activities,
    userSearch,
    setUserSearch,
    userStatusFilter,
    setUserStatusFilter,
    filteredUsers,
    creditAdjustMap,
    setCreditAdjustMap,
    handleAdjustCredits,
    handleVerifyUserEmail,
    handleUserStatus,
    handleDeleteUser,
    orderStats,
    handleCreateCoupon,
    newCouponCode,
    setNewCouponCode,
    newCouponPct,
    setNewCouponPct,
    coupons,
    handleDeleteCoupon,
    orders,
    handleMarkOrderPaid,
    resources,
    mainPages,
    pages,
    diagnostics,
    supabaseConfigured,
    runSystemAction,
    testEmailTarget,
    setTestEmailTarget,
    handleSaveSettings,
    settingsMap,
    setSettingsMap,
  };
}
export type AdminConsoleModel = ReturnType<typeof useAdminConsole>;
