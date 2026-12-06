import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, KeyRound, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { PageShell } from '@/components/layout/PageShell';
import { CaptchaField } from '@/components/auth/CaptchaField';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import { ApiError, apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

type AuthMode = 'signin' | 'signup';
type MethodTab = 'password' | 'magic' | 'reset';

interface BackendAuthResponse {
  success?: boolean;
  requiresOtp?: boolean;
  otpToken?: string;
  token?: string;
  message?: string;
  canReset?: boolean;
  user?: {
    id: string;
    email: string;
    fullName?: string;
    jobTitle?: string;
    role: string;
    org_id?: string;
  };
  org?: {
    id: string;
    name: string;
    plan?: string;
    included_interviews?: number;
  };
}

export function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    isAuthenticated,
    loading,
    supabaseConfig,
    signInWithSupabasePassword,
    signUpWithSupabasePassword,
    signInWithOAuth,
    sendMagicLink,
    completeBackendSession,
  } = useAuth();

  const initialMode: AuthMode = location.pathname.includes('signup') ? 'signup' : 'signin';
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [method, setMethod] = useState<MethodTab>('password');

  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [jobTitle, setJobTitle] = useState('');

  // OTP / Reset states
  const [otpStep, setOtpStep] = useState<{
    email: string;
    otpToken: string;
    tempToken?: string;
    purpose: 'signup' | 'login' | 'reset';
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [captchaPayload, setCaptchaPayload] = useState<Record<string, string>>({});
  const [captchaRefresh, setCaptchaRefresh] = useState(0);

  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<'google' | 'github' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const nextPath = searchParams.get('next') || '/app';
  const inviteToken = searchParams.get('inviteToken') || '';

  useEffect(() => {
    setMode(location.pathname.includes('signup') ? 'signup' : 'signin');
    setOtpStep(null);
    setErrorMsg('');
    setStatusMsg('');
  }, [location.pathname]);

  useDocumentHead({
    title:
      mode === 'signup'
        ? 'Create Workspace — RoundOne AI'
        : 'Sign In — RoundOne AI',
    description:
      'Sign in or create a RoundOne AI hiring workspace using Supabase Auth (Google, GitHub, Magic Link) or email verification.',
  });

  if (!loading && isAuthenticated) {
    return <Navigate to={nextPath} replace />;
  }

  const googleEnabled =
    !supabaseConfig ||
    (supabaseConfig.enabledProviders?.google !== false &&
      supabaseConfig.verifiedOAuthProviders?.google !== false);
  const githubEnabled =
    !supabaseConfig ||
    (supabaseConfig.enabledProviders?.github !== false &&
      supabaseConfig.verifiedOAuthProviders?.github !== false);

  const handleOAuth = async (provider: 'google' | 'github') => {
    setErrorMsg('');
    setOauthBusy(provider);
    try {
      await signInWithOAuth(provider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OAuth connection failed.');
      setOauthBusy(null);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);

    try {
      const cleanEmail = email.trim().toLowerCase();

      if (mode === 'signup') {
        if (supabaseConfig?.isConfigured && !inviteToken) {
          const sbRes = await signUpWithSupabasePassword({
            email: cleanEmail,
            password,
            fullName: fullName.trim() || cleanEmail.split('@')[0],
            companyName: companyName.trim() || `${cleanEmail.split('@')[0]}'s Workspace`,
          });
          if (sbRes.ok) {
            if (sbRes.needsEmailConfirm) {
              setStatusMsg(
                `Confirmation link dispatched via Supabase Auth to ${cleanEmail}. Check your inbox to complete setup.`,
              );
              return;
            }
            navigate(nextPath, { replace: true });
            return;
          }
          // Fall through cleanly only if Supabase rejected due to existing workspace account; otherwise surface error
          if (!sbRes.error.toLowerCase().includes('already')) {
            setErrorMsg(sbRes.error);
            return;
          }
        }

        const data = await apiFetch<BackendAuthResponse>('/auth/signup', {
          method: 'POST',
          skipAuth: true,
          headers: { 'X-Captcha-Ui': '1' },
          body: JSON.stringify({
            email: cleanEmail,
            password,
            fullName: fullName.trim() || 'Hiring Manager',
            companyName: companyName.trim() || 'My Organization',
            jobTitle: jobTitle.trim() || 'Recruiter',
            inviteToken: inviteToken || undefined,
            ...captchaPayload,
          }),
        });

        if (!data.requiresOtp && data.token && data.user && data.org) {
          completeBackendSession(data.token, data.user, data.org);
          navigate(nextPath, { replace: true });
          return;
        }
        if (data.otpToken) {
          setOtpStep({
            email: cleanEmail,
            otpToken: data.otpToken,
            tempToken: data.token,
            purpose: 'signup',
          });
          setStatusMsg(data.message || `Verification code sent to ${cleanEmail}.`);
        }
        return;
      }

      // Sign in flow: try Supabase Password Auth first when configured, fallback seamlessly to workspace /auth/login
      if (supabaseConfig?.isConfigured) {
        const sbRes = await signInWithSupabasePassword(cleanEmail, password);
        if (sbRes.ok) {
          navigate(nextPath, { replace: true });
          return;
        }
      }

      const loginData = await apiFetch<BackendAuthResponse>('/auth/login', {
        method: 'POST',
        skipAuth: true,
        headers: { 'X-Captcha-Ui': '1' },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          ...captchaPayload,
        }),
      });

      if (!loginData.requiresOtp && loginData.token && loginData.user && loginData.org) {
        completeBackendSession(loginData.token, loginData.user, loginData.org);
        navigate(nextPath, { replace: true });
        return;
      }

      if (loginData.otpToken) {
        setOtpStep({
          email: cleanEmail,
          otpToken: loginData.otpToken,
          purpose: 'login',
        });
        setStatusMsg(loginData.message || `6-digit verification code sent to ${cleanEmail}.`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.payload?.captchaFailed) {
        setCaptchaRefresh((n) => n + 1);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!otpStep) return;
    setErrorMsg('');
    setBusy(true);

    try {
      if (otpStep.purpose === 'reset') {
        await apiFetch('/auth/reset-password-verify', {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({
            email: otpStep.email,
            code: otpCode.trim(),
            otpToken: otpStep.otpToken,
            newPassword,
          }),
        });
        setOtpStep(null);
        setMethod('password');
        setOtpCode('');
        setNewPassword('');
        setStatusMsg('Password updated cleanly. You can now sign in.');
        return;
      }

      if (otpStep.purpose === 'signup' && otpStep.tempToken) {
        const verified = await apiFetch<BackendAuthResponse>('/auth/verify', {
          method: 'POST',
          tokenOverride: otpStep.tempToken,
          body: JSON.stringify({
            code: otpCode.trim(),
            otpToken: otpStep.otpToken,
          }),
        });
        if (verified.user && verified.org) {
          completeBackendSession(verified.token || otpStep.tempToken, verified.user, verified.org);
          navigate(nextPath, { replace: true });
          return;
        }
      }

      const verifiedLogin = await apiFetch<BackendAuthResponse>('/auth/login-otp-verify', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          email: otpStep.email,
          code: otpCode.trim(),
          otpToken: otpStep.otpToken,
        }),
      });
      if (verifiedLogin.token && verifiedLogin.user && verifiedLogin.org) {
        completeBackendSession(verifiedLogin.token, verifiedLogin.user, verifiedLogin.org);
        navigate(nextPath, { replace: true });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleMagicLinkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await sendMagicLink(email, captchaPayload);
      setStatusMsg(res.message || `Magic link sent to ${email.trim().toLowerCase()}.`);
    } catch (err) {
      if (err instanceof ApiError && err.payload?.captchaFailed) {
        setCaptchaRefresh((n) => n + 1);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send magic link.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetRequest = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await apiFetch<BackendAuthResponse>('/auth/reset-password', {
        method: 'POST',
        skipAuth: true,
        headers: { 'X-Captcha-Ui': '1' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), ...captchaPayload }),
      });
      if (res.otpToken) {
        setOtpStep({
          email: email.trim().toLowerCase(),
          otpToken: res.otpToken,
          purpose: 'reset',
        });
        setStatusMsg(res.message || 'Verification code sent to your email.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.payload?.captchaFailed) {
        setCaptchaRefresh((n) => n + 1);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Reset request failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell>
      <section className="py-12 md:py-20">
        <div className="r1-container">
          <div className="mx-auto grid max-w-[980px] grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Dossier Brief */}
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)]">
                  Supabase Workspace Auth
                </p>
                <h1 className="mt-2.5 font-display text-[44px] leading-[1.04] tracking-[-0.02em] text-[var(--text)]">
                  {mode === 'signup' ? (
                    <>
                      Open your{' '}
                      <em className="italic" style={{ color: 'var(--accent)' }}>
                        hiring
                      </em>{' '}
                      workspace.
                    </>
                  ) : (
                    <>
                      Return to your{' '}
                      <em className="italic" style={{ color: 'var(--accent)' }}>
                        dossiers.
                      </em>
                    </>
                  )}
                </h1>
                <p className="mt-4 text-[16px] leading-[1.6] text-[var(--muted)]">
                  Sessions sync across Supabase Auth (Google, GitHub, Magic Links, and email
                  credentials) and issue your isolated organization token with 10 free trial
                  interviews.
                </p>
              </div>

              <MagicBento
                className="mt-8"
                columns={2}
                minCellWidth={170}
                rowHeight={164}
                autoHeight
                interactive
                enableTilt
                enableMagnetism
                textAutoHide={false}
                gap={12}
                radius={14}
                items={[
                  {
                    id: 'auth-trial',
                    label: 'Instant Sandbox',
                    icon: <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />,
                    title: '10 Free Trial Screens',
                    description: 'Test voice screening, rubric scoring, and live coding right after sign-up.',
                  },
                  {
                    id: 'auth-security',
                    label: 'Isolation & Keys',
                    icon: <ShieldCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />,
                    title: 'RLS Postgres & BYOK',
                    description: 'Supply an AES-256-GCM Gemini key, invite reviewers, or publish a careers portal.',
                  },
                ]}
              />
            </div>

            {/* Right Auth Card */}
            <div className="lg:col-span-7">
              <MagicBentoPanel radius={14} bodyClassName="p-6 sm:p-8">
                {/* Mode Tabs */}
                <PillNav
                  tabs
                  fullWidth
                  layout="joined"
                  size="sm"
                  surface="solid"
                  itemStyle="text"
                  hoverEffect="glide"
                  indicator="pill"
                  accent
                  intro={false}
                  collapse="never"
                  ariaLabel="Authentication mode"
                  activeValue={mode}
                  items={[
                    { value: 'signin', label: 'Sign in' },
                    { value: 'signup', label: 'Create account' },
                  ]}
                  onValueChange={(nextMode) => {
                    const next = nextMode as AuthMode;
                    setMode(next);
                    setOtpStep(null);
                    setErrorMsg('');
                    if (next === 'signup') setMethod('password');
                  }}
                />

                {/* OAuth Providers via Supabase */}
                {!otpStep && (googleEnabled || githubEnabled) && (
                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">
                      <span>Continue via Supabase OAuth</span>
                      <span style={{ color: 'var(--accent)' }}>10 free screens</span>
                    </div>
                    <div
                      className={`grid gap-2.5 ${googleEnabled && githubEnabled ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
                    >
                      {googleEnabled && (
                        <button
                          type="button"
                          disabled={oauthBusy !== null}
                          onClick={() => handleOAuth('google')}
                          className="r1-btn-secondary w-full text-[14px]"
                        >
                          {oauthBusy === 'google' ? 'Connecting Google...' : 'Continue with Google'}
                        </button>
                      )}
                      {githubEnabled && (
                        <button
                          type="button"
                          disabled={oauthBusy !== null}
                          onClick={() => handleOAuth('github')}
                          className="r1-btn-secondary w-full text-[14px]"
                        >
                          {oauthBusy === 'github' ? 'Connecting GitHub...' : 'Continue with GitHub'}
                        </button>
                      )}
                    </div>

                    <div className="my-5 flex items-center gap-3 text-[12px] text-[var(--muted)]">
                      <span className="h-px flex-1 bg-[var(--border)]" />
                      <span className="font-mono uppercase">or with email</span>
                      <span className="h-px flex-1 bg-[var(--border)]" />
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-4 rounded-[8px] border px-3.5 py-2.5 text-[13px]"
                    style={{
                      borderColor: 'var(--status-red-text)',
                      backgroundColor: 'var(--status-red-bg)',
                      color: 'var(--status-red-text)',
                    }}
                  >
                    {errorMsg}
                  </div>
                )}

                {statusMsg && (
                  <div
                    role="status"
                    className="mb-4 rounded-[8px] border px-3.5 py-2.5 text-[13px]"
                    style={{
                      borderColor: 'var(--status-green-text)',
                      backgroundColor: 'var(--status-green-bg)',
                      color: 'var(--status-green-text)',
                    }}
                  >
                    {statusMsg}
                  </div>
                )}

                {/* OTP Verification Sub-Flow */}
                {otpStep ? (
                  <form onSubmit={handleOtpSubmit} className="space-y-4">
                    <div>
                      <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                        6-digit code for {otpStep.email}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        required
                        placeholder="Enter 6-digit code"
                        className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[16px] tracking-widest text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>

                    {otpStep.purpose === 'reset' && (
                      <div>
                        <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                          New Password
                        </label>
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          minLength={6}
                          placeholder="Minimum 6 characters"
                          className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button type="submit" disabled={busy} className="r1-btn-primary flex-1">
                        {busy ? 'Verifying...' : 'Confirm & Continue'}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setOtpStep(null)}
                        className="r1-btn-secondary"
                      >
                        Back
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    {/* Sign-In Sub-Method Switch */}
                    {mode === 'signin' && (
                      <div className="mb-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setMethod('password')}
                          className="inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 font-mono text-[12px]"
                          style={{
                            borderColor:
                              method === 'password' ? 'var(--accent)' : 'var(--border)',
                            color: method === 'password' ? 'var(--text)' : 'var(--muted)',
                          }}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Password
                        </button>
                        <button
                          type="button"
                          onClick={() => setMethod('magic')}
                          className="inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 font-mono text-[12px]"
                          style={{
                            borderColor: method === 'magic' ? 'var(--accent)' : 'var(--border)',
                            color: method === 'magic' ? 'var(--text)' : 'var(--muted)',
                          }}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Magic Link
                        </button>
                        <button
                          type="button"
                          onClick={() => setMethod('reset')}
                          className="inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 font-mono text-[12px]"
                          style={{
                            borderColor: method === 'reset' ? 'var(--accent)' : 'var(--border)',
                            color: method === 'reset' ? 'var(--text)' : 'var(--muted)',
                          }}
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Reset password
                        </button>
                      </div>
                    )}

                    {method === 'magic' && mode === 'signin' ? (
                      <form onSubmit={handleMagicLinkSubmit} className="space-y-4">
                        <div>
                          <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                            Work email
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="alex@company.com"
                            className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                          />
                        </div>
                        <CaptchaField
                          onPayloadChange={setCaptchaPayload}
                          refreshSignal={captchaRefresh}
                        />
                        <button type="submit" disabled={busy} className="r1-btn-primary w-full">
                          {busy ? 'Sending Magic Link...' : 'Send passwordless link'}
                        </button>
                      </form>
                    ) : method === 'reset' && mode === 'signin' ? (
                      <form onSubmit={handleResetRequest} className="space-y-4">
                        <div>
                          <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                            Account email
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="alex@company.com"
                            className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                          />
                        </div>
                        <CaptchaField
                          onPayloadChange={setCaptchaPayload}
                          refreshSignal={captchaRefresh}
                        />
                        <button type="submit" disabled={busy} className="r1-btn-primary w-full">
                          {busy ? 'Sending code...' : 'Send password reset code'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handlePasswordSubmit} className="space-y-4">
                        {mode === 'signup' && (
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                              <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                                Full name
                              </label>
                              <input
                                type="text"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                required
                                placeholder="Priya Nair"
                                className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                                Organization
                              </label>
                              <input
                                type="text"
                                value={companyName}
                                onChange={(e) => setCompanyName(e.target.value)}
                                required={!inviteToken}
                                placeholder="Acme Systems"
                                className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                              />
                            </div>
                          </div>
                        )}

                        {mode === 'signup' && (
                          <div>
                            <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                              Role / Title
                            </label>
                            <input
                              type="text"
                              value={jobTitle}
                              onChange={(e) => setJobTitle(e.target.value)}
                              placeholder="VP Engineering / Technical Recruiter"
                              className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                            Work email
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="alex@company.com"
                            className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-mono text-[12px] uppercase text-[var(--muted)]">
                            Password
                          </label>
                          <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={6}
                            placeholder={mode === 'signup' ? 'Create password (6+ chars)' : 'Your password'}
                            className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                          />
                        </div>

                        <CaptchaField
                          onPayloadChange={setCaptchaPayload}
                          refreshSignal={captchaRefresh}
                        />

                        <button type="submit" disabled={busy} className="r1-btn-primary w-full">
                          {busy
                            ? mode === 'signup'
                              ? 'Creating workspace...'
                              : 'Signing in...'
                            : mode === 'signup'
                              ? 'Create workspace'
                              : 'Sign in to workspace'}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </form>
                    )}
                  </>
                )}

                <p className="mt-5 text-center text-[13px] text-[var(--muted)]">
                  By continuing you agree to our{' '}
                  <Link to="/terms" className="text-[var(--text)] underline">
                    Terms
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy" className="text-[var(--text)] underline">
                    DPDP Privacy Notice
                  </Link>
                  .
                </p>
              </MagicBentoPanel>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
