import { PrivacyFooter } from '@/components/layout/PrivacyLink';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound, Loader2, Mail, Moon, Sun } from 'lucide-react';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useState } from 'react';
import { AdminProgress } from '@/components/admin/AdminProgress';
import type { AuthMode } from './types';
import { GoogleMark, GitHubMark } from '@/components/auth/ProviderMarks';
import type { AdminConsoleModel } from './useAdminConsole';
export function SignIn({ model }: { model: AdminConsoleModel }) {
  const {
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
  } = model;
  const [passwordSelected, setPasswordMode] = useState(false);
  const linksEnabled = supabaseRuntime?.emailLinksEnabled !== false;
  const passwordMode = passwordSelected || !linksEnabled;
  const busy = providerBusy || authBusy;
  const hasProvider = supabaseRuntime?.isConfigured !== false;
  const homeMode = hasProvider ? 'provider' : 'login';
  const verifying = authStep === 'verify';
  const switchMode = (mode: AuthMode, password = false) => {
    setPasswordMode(password);
    setAuthPassword('');
    setAuthMode(mode);
    setAuthStep('request');
    setAuthError('');
    setAuthHint('');
    setProviderError('');
    setProviderNotice('');
    setProviderPassword('');
    setAuthOtp('');
  };
  return (
    <>
      <div className="fh-admin-login flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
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
              Back to FlexHire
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
          <MagicBentoPanel
            radius={20}
            className="r1-entry-sheet w-full max-w-lg"
            bodyClassName="p-7 sm:p-8"
          >
            {authMode !== 'reset' && <AdminProgress step={1} />}
            <h1 className="font-display text-[36px] leading-[1.08] tracking-[-0.02em]">
              {verifying
                ? 'Check your email'
                : authMode === 'register'
                  ? 'Join the admin team'
                  : authMode === 'reset'
                    ? 'Reset admin password'
                    : 'Admin sign in'}
            </h1>
            {!verifying && (
              <p className="mt-2 text-sm text-[var(--muted)]">
                {authMode === 'register'
                  ? 'Use the invitation code and email address from your invite.'
                  : authMode === 'reset'
                    ? 'We’ll email you a code to reset your FlexHire admin password.'
                    : authMode === 'login'
                      ? 'Enter the name and Admin ID on your team account.'
                      : 'Use your FlexHire team account.'}
              </p>
            )}
            {authHint && (
              <div
                role="status"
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
                role="alert"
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

            {hasProvider && !verifying && (authMode === 'provider' || authMode === 'login') && (
              <div className="mt-5 space-y-4">
                {(googleEnabled || githubEnabled) && (
                  <>
                    <div className="flex gap-2">
                      {googleEnabled && (
                        <button
                          type="button"
                          onClick={() => void handleProviderOAuth('google')}
                          disabled={busy}
                          aria-label="Continue with Google"
                          className="r1-btn-secondary min-h-11 flex-1 justify-center"
                        >
                          <GoogleMark />
                          Google
                        </button>
                      )}
                      {githubEnabled && (
                        <button
                          type="button"
                          onClick={() => void handleProviderOAuth('github')}
                          disabled={busy}
                          aria-label="Continue with GitHub"
                          className="r1-btn-secondary min-h-11 flex-1 justify-center"
                        >
                          <GitHubMark />
                          GitHub
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[var(--muted)]">
                      <hr className="flex-1 border-[var(--border)]" />
                      or
                      <hr className="flex-1 border-[var(--border)]" />
                    </div>
                  </>
                )}
                <div
                  className="fh-admin-modes grid gap-1 rounded-[14px] bg-[var(--surface-subtle)] p-1"
                  role="group"
                  aria-label="Sign-in method"
                >
                  <button
                    type="button"
                    disabled={busy || !linksEnabled}
                    title={
                      linksEnabled
                        ? undefined
                        : 'Email links are unavailable. Use Password or Admin ID.'
                    }
                    aria-pressed={authMode === 'provider' && !passwordMode}
                    onClick={() => switchMode('provider')}
                  >
                    Email link
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={authMode === 'provider' && passwordMode}
                    onClick={() => switchMode('provider', true)}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={authMode === 'login'}
                    onClick={() => switchMode('login')}
                  >
                    Admin ID
                  </button>
                </div>
              </div>
            )}

            {authMode === 'provider' && (
              <div className="mt-4 space-y-4">
                {providerNotice && (
                  <div
                    role="status"
                    className="rounded-[8px] border px-3.5 py-2.5 text-[13px]"
                    style={{
                      borderColor: 'var(--status-green-text)',
                      backgroundColor: 'var(--status-green-bg)',
                      color: 'var(--status-green-text)',
                    }}
                  >
                    {providerNotice}
                  </div>
                )}

                {providerError && (
                  <div
                    role="alert"
                    className="rounded-[8px] border px-3.5 py-2.5 text-[13px]"
                    style={{
                      borderColor: 'var(--status-red-text)',
                      backgroundColor: 'var(--status-red-bg)',
                      color: 'var(--status-red-text)',
                    }}
                  >
                    <p>{providerError}</p>
                    <button
                      type="button"
                      className="mt-1 min-h-10 font-semibold underline underline-offset-4"
                      onClick={() => switchMode('login')}
                    >
                      Use Admin ID instead
                    </button>
                  </div>
                )}

                {providerNotice ? (
                  <button
                    type="button"
                    className="r1-btn-secondary w-full"
                    onClick={() => {
                      setProviderEmail('');
                      switchMode('provider');
                    }}
                  >
                    Use another email
                  </button>
                ) : (
                  <form
                    onSubmit={passwordMode ? handleProviderPasswordLogin : handleProviderMagicLink}
                    className="space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="admin-providerEmail"
                        className="mb-1.5 block text-[13px] font-medium"
                      >
                        Admin email
                      </label>
                      <input
                        id="admin-providerEmail"
                        type="email"
                        autoComplete="email"
                        required
                        value={providerEmail}
                        onChange={(e) => setProviderEmail(e.target.value)}
                        placeholder="admin@company.com"
                        className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                      />
                    </div>
                    {passwordMode && (
                      <div>
                        <label
                          htmlFor="admin-providerPassword"
                          className="mb-1.5 block text-[13px] font-medium"
                        >
                          Password
                        </label>
                        <input
                          id="admin-providerPassword"
                          type="password"
                          autoComplete="current-password"
                          required
                          value={providerPassword}
                          onChange={(e) => setProviderPassword(e.target.value)}
                          placeholder="Your password"
                          className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                        />
                      </div>
                    )}
                    <button type="submit" disabled={busy} className="r1-btn-primary w-full">
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : passwordMode ? (
                        <KeyRound size={17} />
                      ) : (
                        <Mail size={17} />
                      )}
                      {busy
                        ? 'Please wait…'
                        : passwordMode
                          ? 'Sign in with password'
                          : 'Email me a sign-in link'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {authMode === 'login' && authStep === 'request' && (
              <form onSubmit={handleLoginRequest} className="mt-5 space-y-4">
                {providerError && (
                  <p role="alert" className="text-sm text-[var(--status-red-text)]">
                    {providerError}
                  </p>
                )}
                <div>
                  <label htmlFor="admin-authName" className="mb-1.5 block text-[13px] font-medium">
                    Admin full name
                  </label>
                  <input
                    id="admin-authName"
                    autoComplete="name"
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Your full name"
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-authAdminId"
                    className="mb-1.5 block text-[13px] font-medium"
                  >
                    Admin ID
                  </label>
                  <input
                    id="admin-authAdminId"
                    type="text"
                    required
                    value={authAdminId}
                    onChange={(e) => setAuthAdminId(e.target.value)}
                    placeholder="ADM-ADI-4910"
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[14px] uppercase"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  Email my sign-in code
                </button>
              </form>
            )}

            {authMode === 'login' && authStep === 'verify' && (
              <form onSubmit={handleLoginVerify} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="admin-authOtp" className="mb-1.5 block text-[13px] font-medium">
                    6-digit email code
                  </label>
                  <input
                    id="admin-authOtp"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    type="text"
                    required
                    value={authOtp}
                    onChange={(e) => setAuthOtp(e.target.value.replace(/\s/g, ''))}
                    placeholder="000000"
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[16px] tracking-[0.2em]"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? 'Verifying…' : 'Verify email'}
                </button>
              </form>
            )}

            {authMode === 'register' && authStep === 'request' && (
              <form onSubmit={handleRegisterRequest} className="mt-5 space-y-4">
                <label className="block">
                  Invitation code
                  <input
                    className="r1-input w-full"
                    required
                    type="password"
                    autoComplete="off"
                    value={inviteToken}
                    onChange={(e) =>
                      setInviteToken(
                        e.target.value.includes('-')
                          ? e.target.value.trim().toUpperCase()
                          : e.target.value.trim(),
                      )
                    }
                  />
                </label>
                <div>
                  <label htmlFor="admin-authName" className="mb-1.5 block text-[13px] font-medium">
                    Full name
                  </label>
                  <input
                    id="admin-authName"
                    autoComplete="name"
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-authEmail" className="mb-1.5 block text-[13px] font-medium">
                    Admin email
                  </label>
                  <input
                    id="admin-authEmail"
                    autoComplete="email"
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-authPassword"
                    className="mb-1.5 block text-[13px] font-medium"
                  >
                    Create an admin password (8+ characters)
                  </label>
                  <input
                    id="admin-authPassword"
                    autoComplete="new-password"
                    type="password"
                    required
                    minLength={8}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? 'Joining admin team…' : 'Join admin team'}
                </button>
              </form>
            )}

            {authMode === 'register' && authStep === 'verify' && (
              <form onSubmit={handleRegisterVerify} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="admin-authOtp" className="mb-1.5 block text-[13px] font-medium">
                    6-digit email code
                  </label>
                  <input
                    id="admin-authOtp"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    type="text"
                    required
                    value={authOtp}
                    onChange={(e) => setAuthOtp(e.target.value.replace(/\s/g, ''))}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[16px]"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? 'Creating account…' : 'Verify and join team'}
                </button>
              </form>
            )}

            {authMode === 'reset' && authStep === 'request' && (
              <form onSubmit={handleResetRequest} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="admin-authEmail" className="mb-1.5 block text-[13px] font-medium">
                    Admin email
                  </label>
                  <input
                    id="admin-authEmail"
                    autoComplete="email"
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px]"
                  />
                </div>
                <button type="submit" disabled={authBusy} className="r1-btn-primary w-full">
                  {authBusy ? 'Sending…' : 'Send reset code'}
                </button>
              </form>
            )}

            {authMode === 'reset' && authStep === 'verify' && (
              <form onSubmit={handleResetVerify} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="admin-authOtp" className="mb-1.5 block text-[13px] font-medium">
                    6-digit reset code
                  </label>
                  <input
                    id="admin-authOtp"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    type="text"
                    required
                    value={authOtp}
                    onChange={(e) => setAuthOtp(e.target.value.replace(/\s/g, ''))}
                    className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 font-mono text-[15px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-authPassword"
                    className="mb-1.5 block text-[13px] font-medium"
                  >
                    New password
                  </label>
                  <input
                    id="admin-authPassword"
                    autoComplete="new-password"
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

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 border-t border-[var(--border)] pt-3 text-sm">
              {verifying ? (
                <button
                  type="button"
                  className="fh-admin-link"
                  disabled={busy}
                  onClick={() => {
                    setAuthStep('request');
                    setAuthError('');
                    setAuthHint('');
                    setAuthOtp('');
                  }}
                >
                  Back to details
                </button>
              ) : authMode === 'register' || authMode === 'reset' ? (
                <button
                  type="button"
                  className="fh-admin-link"
                  disabled={busy}
                  onClick={() => switchMode(homeMode)}
                >
                  Back to sign in
                </button>
              ) : (
                <>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      className="fh-admin-link"
                      disabled={busy}
                      onClick={() => switchMode('reset')}
                    >
                      Reset admin password
                    </button>
                  )}
                  <span className="text-[var(--muted)]">Have an invitation?</span>
                  <button
                    type="button"
                    className="fh-admin-link"
                    disabled={busy}
                    onClick={() => switchMode('register')}
                  >
                    Join with a code
                  </button>
                </>
              )}
            </div>
            <PrivacyFooter />
          </MagicBentoPanel>
        </main>
      </div>
    </>
  );
}
