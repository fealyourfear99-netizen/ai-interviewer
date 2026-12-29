import { PrivacyLink, TermsLink, CookieSettings } from '@/components/layout/PrivacyLink';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useAuth } from '@/contexts/AuthContext';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import { workspaceDestination } from '@/lib/recruiterSetup';
import { useDocumentHead } from '@/lib/seo';

export function AuthCallbackPage() {
  // A second email link can change only the fragment in an already open tab.
  const { hash, search, pathname } = useLocation();
  const fragment = new URLSearchParams(hash.slice(1));
  const query = new URLSearchParams(search);
  const failed = ['error', 'error_code', 'error_description'].some(
    (key) => query.has(key) || fragment.has(key),
  );
  const isAdmin = /^\/admin(?:\.html)?\/?$/.test(pathname);
  // Hosted mail verifies at Supabase before returning a session fragment.
  // Keep OAuth on PKCE and never treat a provider fragment as an approved admin session.
  if (fragment.has('access_token') || (isAdmin && failed)) {
    const hosted = !failed && fragment.get('type') === 'magiclink';
    return (
      <ConfirmEmailLink
        admin={isAdmin}
        token={hosted ? fragment.get('access_token') || '' : ''}
        hostedRefresh={hosted ? fragment.get('refresh_token') || '' : ''}
      />
    );
  }
  const token = fragment.get('sign_in');
  if (token && !failed)
    return <ConfirmEmailLink token={token} admin={fragment.get('destination') === 'admin'} />;
  return <ProviderCallback failed={failed} />;
}

// A mail scanner opening the URL must not consume the one-time link.
function ConfirmEmailLink({
  token,
  admin,
  hostedRefresh,
}: {
  token: string;
  admin: boolean;
  hostedRefresh?: string;
}) {
  const [account, setAccount] = useState('');
  const hosted = hostedRefresh !== undefined;
  const invalid = 'This link is invalid or has expired. Request a new link to continue.';
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const { syncSupabaseAccessToken } = useAuth();
  useDocumentHead({
    title: 'Confirm sign-in | FlexHire',
    description: 'Confirm your one-time email link.',
  });
  useEffect(() => {
    window.history.replaceState(window.history.state, '', window.location.pathname);
    setError('');
    setAccount('');
    if (!hosted) return;
    let current = true;
    async function identify() {
      if (!token || !hostedRefresh) throw new Error();
      const { client } = await getSupabaseBrowserClient(false, admin);
      if (!client) throw new Error();
      const { data, error } = await client.auth.getUser(token);
      if (error || !data.user?.email_confirmed_at || !data.user.email) throw new Error();
      if (current) setAccount(data.user.email);
    }
    void identify().catch(() => {
      if (current) setError(invalid);
    });
    return () => {
      current = false;
    };
  }, [token, admin, hosted, hostedRefresh]);

  async function confirm() {
    if (pending) return;
    setPending(true);
    try {
      const { client } = await getSupabaseBrowserClient(false, admin);
      if (!client) throw new Error();
      if (hosted && !admin) {
        await syncSupabaseAccessToken(token);
        window.location.replace('/app');
        return;
      }
      const { data, error } = hostedRefresh
        ? await client.auth.setSession({ access_token: token, refresh_token: hostedRefresh })
        : await client.auth.verifyOtp({ token_hash: token, type: 'email' });
      if (error || !data.session || (hosted && data.session.user.email !== account)) {
        setError(invalid);
        return;
      }
      if (admin) {
        // AdminPage still exchanges the provider session and enforces the access code.
        window.location.replace('/admin');
      } else {
        await syncSupabaseAccessToken(data.session.access_token);
        window.location.replace('/app');
      }
    } catch {
      setError('We couldn’t finish signing you in. Return to sign in and try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main
      className={`${admin ? 'fh-admin-login' : 'fh-confirm r1-public fh-access'} grid min-h-screen place-items-center px-5 py-16`}
    >
      <MagicBentoPanel className="r1-entry-sheet w-full max-w-lg" bodyClassName="p-6 sm:p-8">
        <span className="text-sm font-semibold text-[var(--accent)]">FlexHire</span>
        <h1 className="mt-2 font-display text-3xl">
          {admin ? 'Confirm admin sign-in' : 'Confirm workspace sign-in'}
        </h1>
        {error ? (
          <p className="my-5" role="alert">
            {error}
          </p>
        ) : (
          <>
            <p className="my-5 text-[var(--muted)]">
              Only continue if you requested this link.
              {admin && ' Next, verify your access code.'}
            </p>
            {hosted && <p className="mb-4 break-all">{account || 'Verifying your email…'}</p>}
            <button
              type="button"
              className="r1-btn-primary w-full"
              disabled={pending || (hosted && !account)}
              onClick={confirm}
            >
              {pending
                ? 'Verifying…'
                : admin
                  ? 'Continue to admin verification'
                  : 'Continue to workspace'}
            </button>
          </>
        )}
        <Link to={admin ? '/admin' : '/signin'} className="r1-btn-secondary mt-3 w-full">
          Return to sign in
        </Link>
        <footer className="mt-4 text-center">
          <PrivacyLink />
          <TermsLink /> <CookieSettings />
        </footer>
      </MagicBentoPanel>
    </main>
  );
}

function ProviderCallback({ failed }: { failed: boolean }) {
  useDocumentHead({
    title: 'Completing Sign-In | FlexHire',
    description: 'Verifying Supabase authentication session and syncing organization workspace.',
  });

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { syncSupabaseAccessToken } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('Checking your sign-in…');

  useEffect(() => {
    let active = true;

    async function completeOAuth() {
      try {
        if (failed) {
          window.history.replaceState(window.history.state, '', window.location.pathname);
          throw new Error('Sign-in was cancelled or the link expired. Please try again.');
        }

        const { client } = await getSupabaseBrowserClient();
        if (!client) {
          throw new Error('Supabase Auth is not configured on this server.');
        }

        const { data: initialData, error: initialErr } = await client.auth.getSession();
        if (initialErr) throw initialErr;
        let session = initialData?.session || null;

        const pkceCode = searchParams.get('code');
        if (!session?.access_token && pkceCode) {
          setStatus('Exchanging PKCE authorization code...');
          const { data: exData, error: exErr } = await client.auth.exchangeCodeForSession(pkceCode);
          if (exErr) throw exErr;
          session = exData?.session || null;
        }

        if (!session?.access_token) {
          const { data: sessData, error: sessErr } = await client.auth.getSession();
          if (sessErr) throw sessErr;
          session = sessData?.session || null;
        }

        const accessToken = session?.access_token;
        if (!accessToken) {
          throw new Error(
            'No active authentication session returned. Please try signing in again.',
          );
        }

        setStatus('Syncing workspace organization and permissions...');
        await syncSupabaseAccessToken(accessToken);

        if (active) {
          const next = workspaceDestination(
            searchParams.get('next') || sessionStorage.getItem('r1.oauth.destination'),
          );
          sessionStorage.removeItem('r1.oauth.destination');
          navigate(next, { replace: true });
        }
      } catch (err) {
        if (active) {
          setError('We couldn’t verify this sign-in. Request a new link or try another method.');
        }
      }
    }

    completeOAuth();
    return () => {
      active = false;
    };
  }, [failed, navigate, searchParams, syncSupabaseAccessToken]);

  return (
    <PageShell>
      <section className="py-20">
        <div className="r1-container">
          <MagicBentoPanel
            className="mx-auto max-w-[480px]"
            bodyClassName="p-8 text-center"
            radius={12}
          >
            {error ? (
              <>
                <AlertCircle
                  className="mx-auto h-8 w-8"
                  style={{ color: 'var(--status-red-text)' }}
                />
                <h1 className="mt-4 font-display text-[32px] leading-tight text-[var(--text)]">
                  Sign-in interrupted
                </h1>
                <p className="mt-2.5 text-[15px] text-[var(--muted)]">{error}</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link to="/signin" className="r1-btn-primary no-underline">
                    Return to sign in
                  </Link>
                  <Link to="/" className="r1-btn-secondary no-underline">
                    <ArrowLeft className="h-4 w-4" />
                    Home
                  </Link>
                </div>
              </>
            ) : (
              <>
                <CheckCircle2
                  className="mx-auto h-8 w-8 animate-pulse"
                  style={{ color: 'var(--accent)' }}
                />
                <h1 className="mt-4 font-display text-[32px] leading-tight text-[var(--text)]">
                  Finishing sign-in
                </h1>
                <p className="mt-2 font-mono text-[13px] text-[var(--muted)]">{status}</p>
              </>
            )}
          </MagicBentoPanel>
        </div>
      </section>
    </PageShell>
  );
}
