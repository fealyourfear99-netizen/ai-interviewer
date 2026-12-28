import { PrivacyLink, TermsLink, CookieSettings } from '@/components/layout/PrivacyLink';
import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { AccessHeader } from '@/components/auth/AccessHeader';
import { GoogleMark, GitHubMark } from '@/components/auth/ProviderMarks';
import { CaptchaField } from '@/components/auth/CaptchaField';
import { InterviewSpread } from '@/components/shared/InterviewSpread';
import { workspaceDestination } from '@/lib/recruiterSetup';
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
    user,
    signOut,
    loading,
    supabaseConfig,
    signInWithSupabasePassword,
    signUpWithSupabasePassword,
    signInWithOAuth,
    sendMagicLink,
    completeBackendSession,
  } = useAuth();

  const mode: AuthMode = location.pathname.includes('signup') ? 'signup' : 'signin';
  const linksEnabled = supabaseConfig?.emailLinksEnabled !== false;
  const defaultMethod =
    !linksEnabled ||
    mode === 'signup' ||
    searchParams.has('inviteToken') ||
    searchParams.has('next')
      ? 'password'
      : 'magic';
  const [method, setMethod] = useState<MethodTab>(defaultMethod);

  const [email, setEmail] = useState(
    () => searchParams.get('email') || localStorage.getItem('fh.email') || '',
  );
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const selectMethod = (next: MethodTab) => {
    setMethod(next);
    setErrorMsg('');
    setStatusMsg('');
    setVisible(false);
  };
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

  const nextPath = workspaceDestination(searchParams.get('next'));
  const inviteToken = searchParams.get('inviteToken') || '';
  const skipRoleChooser =
    mode === 'signup' ||
    searchParams.get('role') === 'recruiter' ||
    Boolean(inviteToken) ||
    searchParams.has('next');
  const [roleStep, setRoleStep] = useState<'choose' | 'recruiter'>(
    skipRoleChooser ? 'recruiter' : 'choose',
  );

  useEffect(() => {
    setMethod(defaultMethod);
    setVisible(false);
    setOtpCode('');
    setOtpStep(null);
    setErrorMsg('');
    setStatusMsg('');
    setRoleStep(skipRoleChooser ? 'recruiter' : 'choose');
  }, [location.pathname, defaultMethod, skipRoleChooser]);

  useDocumentHead({
    title:
      roleStep === 'choose' && mode === 'signin'
        ? 'Sign In | Choose Role | FlexHire'
        : mode === 'signup'
          ? 'Create Workspace | FlexHire'
          : 'Sign In | FlexHire',
    description:
      'Sign in as a candidate or recruiter, or create a hiring workspace with Google, GitHub or your work email.',
  });

  if (!loading && isAuthenticated && roleStep === 'recruiter') {
    return <Navigate to={nextPath} replace />;
  }

  const googleEnabled =
    supabaseConfig?.enabledProviders?.google && supabaseConfig.verifiedOAuthProviders?.google;
  const githubEnabled =
    supabaseConfig?.enabledProviders?.github && supabaseConfig.verifiedOAuthProviders?.github;

  const handleOAuth = async (provider: 'google' | 'github') => {
    setErrorMsg('');
    setOauthBusy(provider);
    try {
      sessionStorage.setItem('r1.oauth.destination', nextPath);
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
          await completeBackendSession(data.token, data.user, data.org);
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
        await completeBackendSession(loginData.token, loginData.user, loginData.org);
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
        setStatusMsg('Password updated. You can now sign in.');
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
          await completeBackendSession(
            verified.token || otpStep.tempToken,
            verified.user,
            verified.org,
          );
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
        await completeBackendSession(verifiedLogin.token, verifiedLogin.user, verifiedLogin.org);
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
      setStatusMsg(res.message || `Sign-in link sent to ${email.trim().toLowerCase()}.`);
    } catch (err) {
      if (err instanceof ApiError && err.payload?.captchaFailed) {
        setCaptchaRefresh((n) => n + 1);
      }
      if (err instanceof ApiError && err.status === 503) {
        selectMethod('password');
        setErrorMsg(
          'Email links are unavailable right now. Use your password or another sign-in method.',
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to send a sign-in link.');
      }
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
    <div className="r1-public fh-access">
      <AccessHeader />
      <main className="fh-account">
        <InterviewSpread page={mode}>
          {roleStep === 'choose' && mode === 'signin' && !otpStep ? (
            <div className="space-y-5">
              <div className="fh-access-title">
                <h1>Are you a Candidate or Recruiter?</h1>
              </div>
              <p className="text-[14px] text-[var(--muted)]">
                Choose how you want to continue on FlexHire.
              </p>

              {isAuthenticated && (
                <button className="mb-3 text-sm underline" onClick={() => void signOut()}>
                  Use another account
                </button>
              )}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => navigate('/portal/profile')}
                  className="group flex flex-col justify-between rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg)] p-5 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface-subtle)]"
                >
                  <div>
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent)]">
                      <UserRound className="h-5 w-5" />
                    </div>
                    <strong className="mt-3.5 block text-[16px] text-[var(--text)]">
                      I&apos;m a Candidate
                    </strong>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">
                      Join your interview, complete audio/device checks, or view your profile &amp;
                      scorecards.
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent)]">
                    Continue to Candidate Sign in
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isAuthenticated) {
                      navigate(nextPath, { replace: true });
                    } else {
                      setRoleStep('recruiter');
                    }
                  }}
                  className="group flex flex-col justify-between rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg)] p-5 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface-subtle)]"
                >
                  <div>
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent)]">
                      <BriefcaseBusiness className="h-5 w-5" />
                    </div>
                    <strong className="mt-3.5 block text-[16px] text-[var(--text)]">
                      I&apos;m a Recruiter
                    </strong>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">
                      Sign in to your hiring workspace, create interview rounds, and review
                      candidate scorecards.
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent)]">
                    {isAuthenticated
                      ? 'Continue as ' +
                        (user?.fullName || user?.full_name || user?.email || 'recruiter')
                      : 'Continue to Recruiter Sign in'}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {mode === 'signin' && !otpStep && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setStatusMsg('');
                    setRoleStep('choose');
                  }}
                  className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] transition hover:text-[var(--text)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Change role (Candidate / Recruiter)
                </button>
              )}
              <div
                className="fh-access-title"
                key={otpStep ? 'verify' : method === 'reset' ? 'reset' : mode}
              >
                <h1>
                  {otpStep
                    ? 'Verify your email'
                    : mode === 'signup'
                      ? 'Create your workspace'
                      : method === 'reset'
                        ? 'Reset your password'
                        : 'Recruiter sign in'}
                </h1>
              </div>
              {mode === 'signup' && !otpStep && (
                <p className="mt-2 text-[var(--muted)]">Your first 10 interviews are free</p>
              )}
              {!otpStep && method !== 'reset' && (
                <div role="tablist" aria-label="Authentication mode" className="fh-account-tabs">
                  {[
                    { value: 'signin', label: 'Sign in' },
                    { value: 'signup', label: 'Create account' },
                  ].map((item) => {
                    const selected = mode === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        disabled={busy}
                        onClick={() => {
                          if (!busy && item.value !== mode) {
                            navigate('/' + item.value + location.search);
                          }
                        }}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="mb-4 grid gap-2 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    defaultChecked={localStorage.getItem('fh.trust') === 'yes'}
                    onChange={(e) =>
                      localStorage.setItem('fh.trust', e.target.checked ? 'yes' : 'no')
                    }
                  />
                  Keep me signed in for 30 days on this device
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    defaultChecked={localStorage.getItem('fh.rememberEmail') === 'yes'}
                    onChange={(e) => {
                      localStorage.setItem('fh.rememberEmail', e.target.checked ? 'yes' : 'no');
                      if (!e.target.checked) localStorage.removeItem('fh.email');
                    }}
                  />
                  Remember my email on this device
                </label>
              </div>
              {method !== 'reset' && !otpStep && (googleEnabled || githubEnabled) && (
                <div className="mt-5">
                  <div className="fh-provider-row">
                    {googleEnabled && (
                      <button
                        type="button"
                        disabled={oauthBusy !== null}
                        onClick={() => handleOAuth('google')}
                        className="r1-btn-secondary w-full text-[14px]"
                      >
                        <GoogleMark className="h-5 w-5" />
                        {oauthBusy === 'google' ? (
                          'Connecting…'
                        ) : (
                          <>
                            <span className="sr-only">Continue with </span>Google
                          </>
                        )}
                      </button>
                    )}
                    {githubEnabled && (
                      <button
                        type="button"
                        disabled={oauthBusy !== null}
                        onClick={() => handleOAuth('github')}
                        className="r1-btn-secondary w-full text-[14px]"
                      >
                        <GitHubMark className="h-5 w-5" />
                        {oauthBusy === 'github' ? (
                          'Connecting…'
                        ) : (
                          <>
                            <span className="sr-only">Continue with </span>GitHub
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="my-5 flex items-center gap-3 text-[12px] text-[var(--muted)]">
                    <span className="h-px flex-1 bg-[var(--border)]" />
                    <span className="font-sans">or use your work email</span>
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
                    <label
                      htmlFor="auth-6-digit-code-for"
                      className="block font-sans text-[14px] font-medium text-[var(--text)]"
                    >
                      6-digit code for {otpStep.email}
                    </label>
                    <input
                      id="auth-6-digit-code-for"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      required
                      placeholder="Enter 6-digit code"
                      className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[16px] tracking-widest text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  {otpStep.purpose === 'reset' && (
                    <div>
                      <label
                        htmlFor="auth-new-password"
                        className="block font-sans text-[14px] font-medium text-[var(--text)]"
                      >
                        New Password
                      </label>
                      <input
                        id="auth-new-password"
                        autoComplete="new-password"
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
                      {busy ? 'Verifying...' : 'Verify code'}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setOtpStep(null);
                        setOtpCode('');
                        setNewPassword('');
                        setErrorMsg('');
                        setStatusMsg('');
                      }}
                      className="r1-btn-secondary"
                    >
                      Back
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {linksEnabled && mode === 'signin' && method !== 'reset' && (
                    <div role="group" aria-label="Email sign-in method" className="fh-email-method">
                      <button
                        type="button"
                        disabled={busy}
                        aria-pressed={method === 'password'}
                        onClick={() => selectMethod('password')}
                      >
                        <KeyRound size={16} />
                        Password
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-pressed={method === 'magic'}
                        onClick={() => selectMethod('magic')}
                      >
                        <Mail size={16} />
                        Email link
                      </button>
                    </div>
                  )}
                  {method === 'reset' && (
                    <p className="my-4 text-sm text-[var(--muted)]">
                      Enter your work email to receive a password reset code.
                    </p>
                  )}
                  {method === 'magic' && mode === 'signin' ? (
                    statusMsg ? (
                      <div className="grid gap-3 break-words text-sm">
                        <p>
                          Check the inbox and spam folder for <strong>{email.trim()}</strong>. Open
                          the link to continue.
                        </p>
                        <button
                          type="button"
                          className="r1-btn-secondary"
                          onClick={() => {
                            selectMethod('magic');
                            setCaptchaRefresh((n) => n + 1);
                          }}
                        >
                          Change email or resend
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleMagicLinkSubmit} className="space-y-4">
                        <div>
                          <label
                            htmlFor="auth-work-email"
                            className="block font-sans text-[14px] font-medium text-[var(--text)]"
                          >
                            Work email
                          </label>
                          <input
                            id="auth-work-email"
                            readOnly={busy}
                            autoComplete="email"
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
                          {busy ? 'Sending…' : 'Email me a sign-in link'}
                        </button>
                      </form>
                    )
                  ) : method === 'reset' && mode === 'signin' ? (
                    <form onSubmit={handleResetRequest} className="space-y-4">
                      <div>
                        <label
                          htmlFor="auth-account-email"
                          className="block font-sans text-[14px] font-medium text-[var(--text)]"
                        >
                          Account email
                        </label>
                        <input
                          id="auth-account-email"
                          autoComplete="email"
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
                      <button
                        type="button"
                        onClick={() => selectMethod('password')}
                        className="r1-btn-secondary w-full"
                      >
                        Back to sign in
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handlePasswordSubmit} className="space-y-4">
                      {mode === 'signup' && (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="auth-full-name"
                              className="block font-sans text-[14px] font-medium text-[var(--text)]"
                            >
                              Full name
                            </label>
                            <input
                              id="auth-full-name"
                              autoComplete="name"
                              type="text"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              required
                              placeholder="Priya Nair"
                              className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="auth-organization"
                              className="block font-sans text-[14px] font-medium text-[var(--text)]"
                            >
                              Organization
                            </label>
                            <input
                              id="auth-organization"
                              autoComplete="organization"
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
                          <label
                            htmlFor="auth-role-title"
                            className="block font-sans text-[14px] font-medium text-[var(--text)]"
                          >
                            Job title (optional)
                          </label>
                          <input
                            id="auth-role-title"
                            autoComplete="organization-title"
                            type="text"
                            value={jobTitle}
                            onChange={(e) => setJobTitle(e.target.value)}
                            placeholder="Recruiter"
                            className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                          />
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="auth-work-email"
                          className="block font-sans text-[14px] font-medium text-[var(--text)]"
                        >
                          Work email
                        </label>
                        <input
                          id="auth-work-email"
                          readOnly={busy}
                          autoComplete="email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          placeholder="alex@company.com"
                          className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-3 text-sm font-medium">
                          <label htmlFor="auth-password">Password</label>
                          {mode === 'signin' && (
                            <button
                              type="button"
                              onClick={() => selectMethod('reset')}
                              className="-my-1.5 min-h-10 text-[var(--accent)]"
                            >
                              Forgot password?
                            </button>
                          )}
                        </div>
                        <div className="fh-password">
                          <input
                            id="auth-password"
                            type={visible ? 'text' : 'password'}
                            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={6}
                            placeholder={
                              mode === 'signup' ? 'Create password (6+ chars)' : 'Your password'
                            }
                            className="mt-1.5 h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label={visible ? 'Hide password' : 'Show password'}
                            onClick={() => setVisible((v) => !v)}
                          >
                            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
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
            </>
          )}

          <footer className="mt-5 text-center text-[13px] text-[var(--muted)]">
            By continuing you agree to our <TermsLink /> and{' '}
            <PrivacyLink className="text-[var(--text)] underline" />. <CookieSettings />
          </footer>
        </InterviewSpread>
      </main>
    </div>
  );
}
