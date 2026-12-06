import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Database,
  FileText,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  Moon,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import MagicBento, { MagicBentoGroup, MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import { useTheme } from '@/hooks/useTheme';

const ADMIN_TOKEN_KEY = 'roundone_admin_token';
const ADMIN_PROFILE_KEY = 'roundone_admin_profile_token';
const ADMIN_USER_KEY = 'roundone_admin_user';

interface AdminUser {
  id: string;
  fullName?: string;
  full_name?: string;
  email: string;
  admin_uid?: string;
  role: string;
}

interface AdminStatsPayload {
  stats: {
    users: { total: number; pending: number; approved: number; suspended: number };
    orgs: number;
    jobs: number;
    interviews: {
      total: number;
      completed: number;
      inProgress: number;
      disqualified: number;
      attempted: number;
    };
    candidates: number;
    feedbacks: number;
    tokens: { inputTokens: number; outputTokens: number; estCostInr: number; estCostUsd: number };
    topCompanies: Array<{
      id: string;
      name: string;
      plan?: string;
      included_interviews?: number;
      job_count: number;
      interview_count: number;
      completed_count: number;
      live_count: number;
    }>;
    quickActions: Array<{ type: string; label: string; tone: string }>;
    avgScore: number | null;
    completionRate: number;
    activitiesToday: number;
    charts: { labels: string[]; interviews: number[]; users: number[]; activities: number[] };
  };
}

interface PlatformUserRow {
  id: string;
  full_name: string;
  email: string;
  approval_status: string;
  is_verified: number;
  org_id: string | null;
  org_name: string | null;
  org_plan: string | null;
  org_credits: number | null;
  total_jobs: number;
  total_interviews: number;
  total_spent_usd: number;
  created_at: string;
}

interface BillingOrderRow {
  id: string;
  org_id: string;
  org_name: string | null;
  recruiter_email: string | null;
  type: string;
  plan_id: string | null;
  quantity: number | null;
  amount_usd: number;
  status: string;
  payment_method: string | null;
  utr_number: string | null;
  created_at: string;
}

interface CouponRow {
  code: string;
  discount_percent: number;
  discount_usd: number;
  max_uses: number;
  used_count: number;
  active: number;
}

interface ResourceRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  is_published: number;
  views_count?: number;
}

interface CustomPageRow {
  id: string;
  slug: string;
  title: string;
  placement: string;
  is_published: number;
  link_url: string;
}

interface ActivityItem {
  id?: string;
  action: string;
  actor_email?: string;
  actor_name?: string;
  created_at: string;
}

interface DiagnosticsPayload {
  runtime?: {
    nodeVersion: string;
    nodeEnv: string;
    uptimeSeconds: number;
    memoryRssMb: number;
    memoryHeapMb: number;
    platform: string;
  };
  database?: {
    sqliteOk: boolean;
    postgresConfigured: boolean;
    postgresConnected: boolean;
    postgresLatencyMs: number | null;
    tableCounts: Record<string, number>;
  };
  integrations?: {
    emailConfigured: boolean;
    emailProvider: string;
    stripeConfigured: boolean;
    razorpayConfigured: boolean;
    upiDirectConfigured: boolean;
    bankTransferConfigured: boolean;
  };
}

interface AdminSettingsPayload {
  settings: Record<string, string>;
  supabaseStatus?: { isConfigured: boolean; url?: string };
}

type AdminTab = 'overview' | 'users' | 'billing' | 'cms' | 'system';
type AuthMode = 'login' | 'register' | 'reset';

function readAdminToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

function readAdminUser(): AdminUser | null {
  try {
    const raw = localStorage.getItem(ADMIN_USER_KEY);
    return raw ? (JSON.parse(raw) as AdminUser) : null;
  } catch {
    return null;
  }
}

export function AdminPage() {
  const { isDark, toggleTheme } = useTheme();
  const [adminToken, setAdminToken] = useState<string | null>(() => readAdminToken());
  const [adminUser, setAdminUser] = useState<AdminUser | null>(() => readAdminUser());
  const [registeredAdmins, setRegisteredAdmins] = useState<number>(0);

  // Auth form state
  const [authMode, setAuthMode] = useState<AuthMode>('login');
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

  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [pages, setPages] = useState<CustomPageRow[]>([]);
  const [articleTitle, setArticleTitle] = useState('');
  const [articleSummary, setArticleSummary] = useState('');
  const [articleContent, setArticleContent] = useState('');
  const [articleCategory, setArticleCategory] = useState('Guides');

  const [diagnostics, setDiagnostics] = useState<DiagnosticsPayload | null>(null);
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('');

  const clearAdminSession = useCallback(() => {
    setAdminToken(null);
    setAdminUser(null);
    try {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      localStorage.removeItem(ADMIN_USER_KEY);
    } catch {
      // Ignore storage error
    }
  }, []);

  const persistAdminSession = (token: string, user: AdminUser, profileToken?: string) => {
    setAdminToken(token);
    setAdminUser(user);
    try {
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
      localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(user));
      if (profileToken) localStorage.setItem(ADMIN_PROFILE_KEY, profileToken);
    } catch {
      // Ignore storage error
    }
  };

  useEffect(() => {
    void apiFetch<{ registeredAdmins?: number }>('/api/admin/auth/status', { skipAuth: true })
      .then((res) => setRegisteredAdmins(res.registeredAdmins ?? 0))
      .catch(() => {});
  }, []);

  const loadConsoleTab = useCallback(
    async (activeTab: AdminTab, tok: string) => {
      setLoadingData(true);
      setNotice(null);
      try {
        if (activeTab === 'overview') {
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
            apiFetch<{ resources?: ResourceRow[] }>('/api/admin/resources', {
              tokenOverride: tok,
            }),
            apiFetch<{ pages?: CustomPageRow[] }>('/api/admin/pages', { tokenOverride: tok }),
          ]);
          setResources(rRes.resources || []);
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
    if (adminToken) {
      void loadConsoleTab(tab, adminToken);
    }
  }, [adminToken, tab, loadConsoleTab]);

  // Auth Handlers
  const handleLoginRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const profileToken = localStorage.getItem(ADMIN_PROFILE_KEY) || undefined;
      const res = await apiFetch<{
        otpToken?: string;
        profileToken?: string;
        message?: string;
        fallbackOtp?: string;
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
      if (res.profileToken) localStorage.setItem(ADMIN_PROFILE_KEY, res.profileToken);
      setAuthHint(res.message || 'Enter the 6-digit verification code.');
      if (res.fallbackOtp) setAuthOtp(res.fallbackOtp);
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
      const profileToken = localStorage.getItem(ADMIN_PROFILE_KEY) || undefined;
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
      persistAdminSession(res.token, res.user, res.profileToken);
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
        otpToken?: string;
        message?: string;
        fallbackOtp?: string;
      }>('/api/admin/auth/register-request', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          fullName: authName.trim(),
          email: authEmail.trim(),
          password: authPassword,
        }),
      });
      setAuthOtpToken(res.otpToken || '');
      setAuthHint(res.message || 'Verification code dispatched.');
      if (res.fallbackOtp) setAuthOtp(res.fallbackOtp);
      setAuthStep('verify');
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
          fullName: authName.trim(),
          email: authEmail.trim(),
          password: authPassword,
          otp: authOtp.trim(),
          otpToken: authOtpToken,
        }),
      });
      persistAdminSession(res.token, res.user, res.profileToken);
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
      const res = await apiFetch<{ message?: string }>('/api/admin/auth/forgot-password-verify', {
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
      setAuthHint(res.message || 'Password updated. Sign in with your Name and Admin ID.');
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
    const delta = parseInt(creditAdjustMap[userId] || '10', 10) || 10;
    try {
      const res = await apiFetch<{ message?: string }>(`/api/admin/users/${userId}/credits`, {
        method: 'PUT',
        tokenOverride: adminToken,
        body: JSON.stringify({ creditsDelta: delta }),
      });
      setNotice({ kind: 'ok', text: res.message || 'Credits updated.' });
      void loadConsoleTab('users', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Credit update failed.' });
    }
  };

  const handleVerifyUserEmail = async (userId: string) => {
    if (!adminToken) return;
    try {
      const res = await apiFetch<{ message?: string }>(
        `/api/admin/users/${userId}/verify-email`,
        {
          method: 'POST',
          tokenOverride: adminToken,
          body: JSON.stringify({ action: 'force_verify' }),
        },
      );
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

  const handleCreateArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !articleTitle.trim()) return;
    try {
      await apiFetch('/api/admin/resources', {
        method: 'POST',
        tokenOverride: adminToken,
        body: JSON.stringify({
          title: articleTitle.trim(),
          summary: articleSummary.trim(),
          content: articleContent.trim(),
          category: articleCategory.trim() || 'Guides',
          isPublished: true,
        }),
      });
      setArticleTitle('');
      setArticleSummary('');
      setArticleContent('');
      setNotice({ kind: 'ok', text: 'Article published to /blog.' });
      void loadConsoleTab('cms', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Publish failed.' });
    }
  };

  const handleDeleteResource = async (id: string) => {
    if (!adminToken) return;
    try {
      await apiFetch(`/api/admin/resources/${id}`, { method: 'DELETE', tokenOverride: adminToken });
      void loadConsoleTab('cms', adminToken);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof ApiError ? err.message : 'Delete failed.' });
    }
  };

  const handleDeletePage = async (id: string) => {
    if (!adminToken) return;
    try {
      await apiFetch(`/api/admin/pages/${id}`, { method: 'DELETE', tokenOverride: adminToken });
      void loadConsoleTab('cms', adminToken);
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
  if (!adminToken) {
    return (
      <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
        <header
          className="border-b"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="r1-container flex h-16 items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-[14px] text-[var(--muted)] no-underline hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to RoundOne AI
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="r1-container flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-md rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent)]">
                Platform Operations
              </span>
              <span className="font-mono text-[11px] text-[var(--muted)]">
                {registeredAdmins} registered
              </span>
            </div>
            <h1 className="mt-2 font-display text-[36px] leading-[1.08] tracking-[-0.02em]">
              {authMode === 'login'
                ? 'Superadmin sign in'
                : authMode === 'register'
                  ? 'Register platform admin'
                  : 'Reset admin password'}
            </h1>
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              {authMode === 'login'
                ? 'Two-step verification using your registered Name, Unique Admin ID, and 6-digit email OTP.'
                : authMode === 'register'
                  ? 'Issue a readable Unique Admin ID verified via 6-digit email code.'
                  : 'Reset an administrator password with an email OTP.'}
            </p>

            {/* Mode Switch */}
            <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-1">
              {(['login', 'register', 'reset'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setAuthMode(m);
                    setAuthStep('request');
                    setAuthError('');
                    setAuthHint('');
                  }}
                  className="rounded-[6px] py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors"
                  style={{
                    backgroundColor: authMode === m ? 'var(--surface)' : 'transparent',
                    color: authMode === m ? 'var(--text)' : 'var(--muted)',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>

            {authHint && (
              <div
                className="mt-4 rounded-[8px] border px-3.5 py-2.5 text-[13px]"
                style={{
                  borderColor: 'var(--status-green-text)',
                  backgroundColor: 'var(--status-green-bg)',
                  color: 'var(--status-green-text)',
                }}
              >
                {authHint}
              </div>
            )}

            {authError && (
              <div
                className="mt-4 rounded-[8px] border px-3.5 py-2.5 text-[13px]"
                style={{
                  borderColor: 'var(--status-red-text)',
                  backgroundColor: 'var(--status-red-bg)',
                  color: 'var(--status-red-text)',
                }}
              >
                {authError}
              </div>
            )}

            {authMode === 'login' && authStep === 'request' && (
              <form onSubmit={handleLoginRequest} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">Admin full name</label>
                  <input
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Aditya Verma"
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">Unique Admin ID</label>
                  <input
                    type="text"
                    required
                    value={authAdminId}
                    onChange={(e) => setAuthAdminId(e.target.value)}
                    placeholder="ADM-ADI-4910"
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[14px] uppercase"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                  Send login OTP
                </button>
              </form>
            )}

            {authMode === 'login' && authStep === 'verify' && (
              <form onSubmit={handleLoginVerify} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">6-digit email OTP</label>
                  <input
                    type="text"
                    required
                    value={authOtp}
                    onChange={(e) => setAuthOtp(e.target.value)}
                    placeholder="000000"
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[16px] tracking-[0.2em]"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthStep('request')}
                    className="r1-btn-secondary flex-1"
                  >
                    Back
                  </button>
                  <button type="submit" disabled={authBusy} className="r1-btn-primary flex-1">
                    {authBusy ? 'Verifying…' : 'Open console'}
                  </button>
                </div>
              </form>
            )}

            {authMode === 'register' && authStep === 'request' && (
              <form onSubmit={handleRegisterRequest} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">Full name</label>
                  <input
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">Admin email</label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">
                    Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? 'Sending OTP…' : 'Send verification OTP'}
                </button>
              </form>
            )}

            {authMode === 'register' && authStep === 'verify' && (
              <form onSubmit={handleRegisterVerify} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">6-digit email OTP</label>
                  <input
                    type="text"
                    required
                    value={authOtp}
                    onChange={(e) => setAuthOtp(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[16px]"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? 'Creating account…' : 'Verify & create admin'}
                </button>
              </form>
            )}

            {authMode === 'reset' && authStep === 'request' && (
              <form onSubmit={handleResetRequest} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">Admin email</label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? 'Sending reset OTP…' : 'Send reset OTP'}
                </button>
              </form>
            )}

            {authMode === 'reset' && authStep === 'verify' && (
              <form onSubmit={handleResetVerify} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">6-digit reset OTP</label>
                  <input
                    type="text"
                    required
                    value={authOtp}
                    onChange={(e) => setAuthOtp(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[15px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium">New password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? 'Resetting…' : 'Save new password'}
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  // Authenticated SuperAdmin Console
  const TABS: Array<{ id: AdminTab; label: string; icon: typeof Activity }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'users', label: 'Users & Orgs', icon: Users },
    { id: 'billing', label: 'Billing & Coupons', icon: Coins },
    { id: 'cms', label: 'CMS', icon: FileText },
    { id: 'system', label: 'System & DB', icon: Server },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{ backgroundColor: 'var(--header-bg)', borderColor: 'var(--border)' }}
      >
        <div className="r1-container flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2 no-underline"
              style={{ color: 'var(--text)' }}
            >
              <span
                className="flex h-7 items-center gap-1.5 rounded-[7px] border px-2 font-mono text-[12px] font-semibold"
                style={{
                  backgroundColor: 'var(--code-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--code-text)',
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                R1
              </span>
              <span className="font-display text-[21px]">Admin Console</span>
            </Link>
            {adminUser?.admin_uid && (
              <span className="hidden rounded-[6px] border border-[var(--border)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)] sm:inline">
                {adminUser.admin_uid}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadConsoleTab(tab, adminToken)}
              aria-label="Refresh admin view"
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
            >
              <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={clearAdminSession}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-medium"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        {/* Sub-nav tabs */}
        <div className="border-t border-[var(--border)] bg-[var(--surface)]">
          <div className="r1-container py-2">
            <PillNav
              tabs
              layout="joined"
              size="sm"
              surface="solid"
              itemStyle="text"
              hoverEffect="glide"
              indicator="pill"
              accent
              intro={false}
              collapse="auto"
              ariaLabel="Admin console sections"
              activeValue={tab}
              items={TABS.map(({ id, label, icon: Icon }) => ({
                value: id,
                label,
                icon: <Icon className="h-4 w-4" aria-hidden="true" />,
              }))}
              onValueChange={(nextTab) => setTab(nextTab as AdminTab)}
            />
          </div>
        </div>
      </header>

      <main className="r1-container flex-1 py-8">
        <MagicBentoGroup>
        {notice && (
          <div
            className="mb-6 flex items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-[14px]"
            style={{
              borderColor:
                notice.kind === 'ok' ? 'var(--status-green-text)' : 'var(--status-red-text)',
              backgroundColor:
                notice.kind === 'ok' ? 'var(--status-green-bg)' : 'var(--status-red-bg)',
              color:
                notice.kind === 'ok' ? 'var(--status-green-text)' : 'var(--status-red-text)',
            }}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-mono text-[11px]">
              Close
            </button>
          </div>
        )}

        {tab === 'overview' && statsData && (
          <div className="space-y-8">
            <MagicBento
              columns={4}
              minCellWidth={190}
              rowHeight={132}
              autoHeight
              interactive
              enableTilt
              intro={false}
              textAutoHide={false}
              gap={14}
              radius={14}
              items={[
                {
                  id: 'adm-users',
                  title: 'Recruiters & Orgs',
                  content: (
                    <div>
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                        Recruiters &amp; Orgs
                      </span>
                      <p className="mt-2 font-display text-[38px] leading-none">
                        {statsData.users.total}
                      </p>
                      <p className="mt-2 font-mono text-[12px] text-[var(--muted)]">
                        {statsData.orgs} orgs · {statsData.users.pending} pending
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'adm-interviews',
                  title: 'Interviews',
                  content: (
                    <div>
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                        Interviews
                      </span>
                      <p className="mt-2 font-display text-[38px] leading-none">
                        {statsData.interviews.total}
                      </p>
                      <p className="mt-2 font-mono text-[12px] text-[var(--muted)]">
                        {statsData.interviews.completed} completed · {statsData.completionRate}% rate
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'adm-score',
                  title: 'Avg Candidate Score',
                  content: (
                    <div>
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                        Avg Candidate Score
                      </span>
                      <p className="mt-2 font-display text-[38px] leading-none">
                        {statsData.avgScore ?? '—'}
                      </p>
                      <p className="mt-2 font-mono text-[12px] text-[var(--muted)]">
                        {statsData.candidates} candidates · {statsData.jobs} roles
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'adm-spend',
                  title: 'Est. AI Inference Spend',
                  content: (
                    <div>
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                        Est. AI Inference Spend
                      </span>
                      <p className="mt-2 font-display text-[38px] leading-none">
                        ${statsData.tokens.estCostUsd}
                      </p>
                      <p className="mt-2 font-mono text-[12px] text-[var(--muted)]">
                        ₹{statsData.tokens.estCostInr} · {statsData.activitiesToday} events today
                      </p>
                    </div>
                  ),
                },
              ]}
            />

            <div className="grid gap-6 lg:grid-cols-2">
              <MagicBentoPanel bodyClassName="p-6" radius={12}>
                <h2 className="font-sans text-[16px] font-semibold">Top Organizations</h2>
                <div className="mt-4 divide-y divide-[var(--border)]">
                  {(statsData.topCompanies || []).map((c) => (
                    <div key={c.id} className="flex items-center justify-between py-3 text-[14px]">
                      <div>
                        <p className="font-medium">{c.name}</p>
                        <p className="font-mono text-[12px] text-[var(--muted)]">
                          {c.plan || 'free_trial'} · {c.included_interviews ?? 0} credits
                        </p>
                      </div>
                      <span className="font-mono text-[13px] text-[var(--text)]">
                        {c.completed_count}/{c.interview_count} done
                      </span>
                    </div>
                  ))}
                  {statsData.topCompanies?.length === 0 && (
                    <p className="py-4 text-[14px] text-[var(--muted)]">No organization activity yet.</p>
                  )}
                </div>
              </MagicBentoPanel>

              <MagicBentoPanel bodyClassName="p-6" radius={12}>
                <h2 className="font-sans text-[16px] font-semibold">Recent Audit Trail</h2>
                <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto">
                  {activities.map((a, i) => (
                    <div
                      key={a.id || i}
                      className="flex items-start justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[13px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[12px] font-semibold">{a.action}</p>
                        <p className="truncate text-[12px] text-[var(--muted)]">
                          {a.actor_email || a.actor_name || 'System'}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--muted)]">
                        {String(a.created_at || '').slice(0, 16)}
                      </span>
                    </div>
                  ))}
                </div>
              </MagicBentoPanel>
            </div>
          </div>
        )}

        {tab === 'users' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search recruiter name, email, or organization…"
                className="h-10 w-full max-w-sm rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[14px]"
              />
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="h-10 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[14px]"
              >
                <option value="all">All statuses</option>
                <option value="approved">Approved</option>
                <option value="pending_approval">Pending approval</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>

            <MagicBentoPanel bodyClassName="overflow-x-auto" radius={12}>
              <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--border)] font-mono text-[11px] uppercase text-[var(--muted)]">
                    <th className="p-3.5">Recruiter</th>
                    <th className="p-3.5">Organization</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Credits</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="p-3.5">
                        <p className="font-medium text-[var(--text)]">{u.full_name}</p>
                        <p className="font-mono text-[12px] text-[var(--muted)]">{u.email}</p>
                      </td>
                      <td className="p-3.5">
                        <p>{u.org_name || '—'}</p>
                        <p className="font-mono text-[11px] text-[var(--muted)]">
                          {u.total_jobs} jobs · {u.total_interviews} interviews
                        </p>
                      </td>
                      <td className="p-3.5 font-mono text-[12px]">
                        <span
                          className="rounded-full px-2.5 py-0.5"
                          style={{
                            backgroundColor:
                              u.approval_status === 'approved'
                                ? 'var(--status-green-bg)'
                                : u.approval_status === 'suspended'
                                  ? 'var(--status-red-bg)'
                                  : 'var(--status-amber-bg)',
                            color:
                              u.approval_status === 'approved'
                                ? 'var(--status-green-text)'
                                : u.approval_status === 'suspended'
                                  ? 'var(--status-red-text)'
                                  : 'var(--status-amber-text)',
                          }}
                        >
                          {u.approval_status}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold">{u.org_credits ?? 0}</span>
                          <input
                            type="number"
                            value={creditAdjustMap[u.id] ?? '10'}
                            onChange={(e) =>
                              setCreditAdjustMap((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            aria-label="Credits delta"
                            className="h-7 w-14 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-1.5 font-mono text-[12px]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleAdjustCredits(u.id)}
                            className="rounded-[6px] border border-[var(--border)] px-2 py-1 font-mono text-[11px]"
                          >
                            +Add
                          </button>
                        </div>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {!u.is_verified && (
                            <button
                              type="button"
                              onClick={() => void handleVerifyUserEmail(u.id)}
                              title="Verify email"
                              className="rounded-[6px] border border-[var(--border)] px-2 py-1 font-mono text-[11px]"
                            >
                              Verify
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void handleUserStatus(
                                u.id,
                                u.approval_status === 'suspended' ? 'approved' : 'suspended',
                              )
                            }
                            className="rounded-[6px] border border-[var(--border)] px-2 py-1 font-mono text-[11px]"
                          >
                            {u.approval_status === 'suspended' ? 'Approve' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(u.id, u.email)}
                            aria-label={`Delete ${u.email}`}
                            className="rounded-[6px] border border-[var(--border)] p-1.5 text-[var(--status-red-text)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MagicBentoPanel>
          </div>
        )}

        {tab === 'billing' && (
          <div className="space-y-8">
            <MagicBento
              columns={3}
              minCellWidth={200}
              rowHeight={116}
              autoHeight
              interactive
              enableTilt
              intro={false}
              textAutoHide={false}
              gap={14}
              radius={14}
              items={[
                {
                  id: 'adm-rev',
                  title: 'Paid Revenue',
                  content: (
                    <div>
                      <span className="font-mono text-[11px] uppercase text-[var(--muted)]">
                        Paid Revenue
                      </span>
                      <p className="mt-2 font-display text-[36px] leading-none">
                        ${orderStats.totalRevenue.toFixed(2)}
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'adm-paid',
                  title: 'Paid Orders',
                  content: (
                    <div>
                      <span className="font-mono text-[11px] uppercase text-[var(--muted)]">
                        Paid Orders
                      </span>
                      <p className="mt-2 font-display text-[36px] leading-none">
                        {orderStats.paidOrders}
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'adm-pending',
                  title: 'Pending Verification',
                  content: (
                    <div>
                      <span className="font-mono text-[11px] uppercase text-[var(--muted)]">
                        Pending Verification
                      </span>
                      <p className="mt-2 font-display text-[36px] leading-none">
                        {orderStats.pendingOrders}
                      </p>
                    </div>
                  ),
                },
              ]}
            />

            <MagicBentoPanel bodyClassName="p-6" radius={12}>
              <h2 className="font-sans text-[16px] font-semibold">Promo Coupons</h2>
              <form onSubmit={handleCreateCoupon} className="mt-4 flex flex-wrap gap-3">
                <input
                  type="text"
                  required
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value)}
                  placeholder="COUPON25"
                  className="h-10 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[13px] uppercase"
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newCouponPct}
                  onChange={(e) => setNewCouponPct(e.target.value)}
                  className="h-10 w-28 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[13px]"
                />
                <button type="submit" className="r1-btn-primary h-10 text-[13px]">
                  <Plus className="h-4 w-4" />
                  Create coupon
                </button>
              </form>
              <div className="mt-4 flex flex-wrap gap-2">
                {coupons.map((c) => (
                  <div
                    key={c.code}
                    className="inline-flex items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-[12px]"
                  >
                    <span className="font-semibold">{c.code}</span>
                    <span className="text-[var(--muted)]">{c.discount_percent}% off</span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCoupon(c.code)}
                      aria-label={`Delete coupon ${c.code}`}
                      className="text-[var(--status-red-text)]"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </MagicBentoPanel>

            <MagicBentoPanel bodyClassName="overflow-x-auto" radius={12}>
              <table className="w-full min-w-[700px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--border)] font-mono text-[11px] uppercase text-[var(--muted)]">
                    <th className="p-3.5">Organization</th>
                    <th className="p-3.5">Type / Plan</th>
                    <th className="p-3.5">Amount</th>
                    <th className="p-3.5">Method / Ref</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="p-3.5">
                        <p className="font-medium">{o.org_name || o.org_id}</p>
                        <p className="font-mono text-[11px] text-[var(--muted)]">
                          {o.recruiter_email || '—'}
                        </p>
                      </td>
                      <td className="p-3.5 font-mono text-[12px]">
                        {o.type === 'subscription' ? o.plan_id : `${o.quantity || 1} credits`}
                      </td>
                      <td className="p-3.5 font-mono font-semibold">${o.amount_usd}</td>
                      <td className="p-3.5 font-mono text-[12px] text-[var(--muted)]">
                        {o.payment_method || 'manual'} {o.utr_number ? `· ${o.utr_number}` : ''}
                      </td>
                      <td className="p-3.5 font-mono text-[12px]">{o.status}</td>
                      <td className="p-3.5 text-right">
                        {o.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => void handleMarkOrderPaid(o.id)}
                            className="rounded-[7px] border border-[var(--border)] px-3 py-1 font-mono text-[11px] font-medium hover:border-[var(--accent)]"
                          >
                            Mark paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MagicBentoPanel>
          </div>
        )}

        {tab === 'cms' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <MagicBentoPanel bodyClassName="p-6" radius={12}>
              <h2 className="font-sans text-[16px] font-semibold">Publish Blog Article</h2>
              <form onSubmit={handleCreateArticle} className="mt-4 space-y-3">
                <input
                  type="text"
                  required
                  value={articleTitle}
                  onChange={(e) => setArticleTitle(e.target.value)}
                  placeholder="Article title"
                  className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                />
                <input
                  type="text"
                  value={articleCategory}
                  onChange={(e) => setArticleCategory(e.target.value)}
                  placeholder="Category (e.g. Engineering)"
                  className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                />
                <input
                  type="text"
                  value={articleSummary}
                  onChange={(e) => setArticleSummary(e.target.value)}
                  placeholder="Short summary"
                  className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                />
                <textarea
                  rows={5}
                  value={articleContent}
                  onChange={(e) => setArticleContent(e.target.value)}
                  placeholder="Full article body…"
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[14px]"
                />
                <button type="submit" className="r1-btn-primary h-10 text-[13px]">
                  Publish to /blog
                </button>
              </form>
            </MagicBentoPanel>

            <div className="space-y-6">
              <MagicBentoPanel bodyClassName="p-6" radius={12}>
                <h2 className="font-sans text-[16px] font-semibold">
                  Published Resources ({resources.length})
                </h2>
                <div className="mt-4 divide-y divide-[var(--border)]">
                  {resources.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium">{r.title}</p>
                        <p className="font-mono text-[11px] text-[var(--muted)]">
                          /{r.slug} · {r.category}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteResource(r.id)}
                        className="text-[var(--status-red-text)]"
                        aria-label={`Delete article ${r.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </MagicBentoPanel>

              <MagicBentoPanel bodyClassName="p-6" radius={12}>
                <h2 className="font-sans text-[16px] font-semibold">
                  Custom Site Pages ({pages.length})
                </h2>
                <div className="mt-4 divide-y divide-[var(--border)]">
                  {pages.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div>
                        <p className="text-[14px] font-medium">{p.title}</p>
                        <p className="font-mono text-[11px] text-[var(--muted)]">
                          /p/{p.slug} · {p.placement}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeletePage(p.id)}
                        className="text-[var(--status-red-text)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {pages.length === 0 && (
                    <p className="py-2 text-[13px] text-[var(--muted)]">No custom pages defined.</p>
                  )}
                </div>
              </MagicBentoPanel>
            </div>
          </div>
        )}

        {tab === 'system' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <MagicBentoPanel bodyClassName="space-y-4 p-6" radius={12}>
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="font-sans text-[16px] font-semibold">
                  Runtime & Supabase Diagnostics
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 font-mono text-[12px]">
                <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <p className="text-[var(--muted)]">PostgreSQL</p>
                  <p className="mt-1 font-semibold">
                    {diagnostics?.database?.postgresConnected
                      ? `Connected (${diagnostics.database.postgresLatencyMs ?? 0}ms)`
                      : 'SQLite primary / PG offline'}
                  </p>
                </div>
                <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <p className="text-[var(--muted)]">Supabase Auth</p>
                  <p className="mt-1 font-semibold">
                    {supabaseConfigured ? 'Configured & Live' : 'Not configured'}
                  </p>
                </div>
                <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <p className="text-[var(--muted)]">Node Runtime</p>
                  <p className="mt-1 font-semibold">
                    {diagnostics?.runtime?.nodeVersion || '—'} ·{' '}
                    {diagnostics?.runtime?.memoryHeapMb ?? 0} MB heap
                  </p>
                </div>
                <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3">
                  <p className="text-[var(--muted)]">Email Delivery</p>
                  <p className="mt-1 font-semibold">
                    {diagnostics?.integrations?.emailConfigured
                      ? `Ready (${diagnostics.integrations.emailProvider})`
                      : 'Missing config'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void runSystemAction('/api/admin/settings/test-db')}
                  className="r1-btn-secondary h-9 px-3 text-[13px]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Test Postgres
                </button>
                <button
                  type="button"
                  onClick={() => void runSystemAction('/api/admin/server/clear-rate-limits')}
                  className="r1-btn-secondary h-9 px-3 text-[13px]"
                >
                  Clear rate limits
                </button>
                <button
                  type="button"
                  onClick={() => void runSystemAction('/api/admin/server/clear-logs')}
                  className="r1-btn-secondary h-9 px-3 text-[13px]"
                >
                  Clear logs
                </button>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
                <input
                  type="email"
                  value={testEmailTarget}
                  onChange={(e) => setTestEmailTarget(e.target.value)}
                  placeholder="test@company.com"
                  className="h-9 flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void runSystemAction('/api/admin/settings/test-email', {
                      recipientEmail: testEmailTarget.trim() || adminUser?.email,
                    })
                  }
                  className="r1-btn-secondary h-9 px-3 text-[13px]"
                >
                  <MailCheck className="h-3.5 w-3.5" />
                  Send test email
                </button>
              </div>
            </MagicBentoPanel>

            <MagicBentoPanel as="form" onSubmit={handleSaveSettings} bodyClassName="space-y-4 p-6" radius={12}>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="font-sans text-[16px] font-semibold">Platform Controls</h2>
              </div>
              <label className="flex items-center justify-between rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3.5 text-[14px]">
                <span>Require Superadmin approval for new recruiters</span>
                <input
                  type="checkbox"
                  checked={settingsMap.require_admin_approval === '1'}
                  onChange={(e) =>
                    setSettingsMap((prev) => ({
                      ...prev,
                      require_admin_approval: e.target.checked ? '1' : '0',
                    }))
                  }
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>
              <div>
                <label className="mb-1 block text-[13px] font-medium">Support email</label>
                <input
                  type="email"
                  value={settingsMap.support_email || ''}
                  onChange={(e) =>
                    setSettingsMap((prev) => ({ ...prev, support_email: e.target.value }))
                  }
                  placeholder="support@roundone.ai"
                  className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-medium">Site tagline</label>
                <input
                  type="text"
                  value={settingsMap.site_tagline || ''}
                  onChange={(e) =>
                    setSettingsMap((prev) => ({ ...prev, site_tagline: e.target.value }))
                  }
                  placeholder="Precision AI technical screening"
                  className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                />
              </div>
              <button type="submit" className="r1-btn-primary h-10 text-[13px]">
                Save settings
              </button>
            </MagicBentoPanel>
          </div>
        )}
        </MagicBentoGroup>
      </main>
    </div>
  );
}
export default AdminPage;
