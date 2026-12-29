import { WorkspaceAgeGate } from '@/components/auth/AgeGate';
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigationType,
  useNavigate,
} from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { shouldSetUpRecruiter, workspaceDestination } from '@/lib/recruiterSetup';
const CandidateProfilePage = lazy(() =>
  import('@/pages/candidate/CandidateProfilePage').then((m) => ({
    default: m.CandidateProfilePage,
  })),
);
const RecruiterSetupPage = lazy(() =>
  import('@/pages/app/RecruiterSetupPage').then((m) => ({ default: m.RecruiterSetupPage })),
);
const HomePage = lazy(() =>
  import('@/pages/public/HomePage').then((m) => ({ default: m.HomePage })),
);

const PricingPage = lazy(() =>
  import('@/pages/public/PricingPage').then((m) => ({ default: m.PricingPage })),
);
const BlogPage = lazy(() =>
  import('@/pages/public/BlogPage').then((m) => ({ default: m.BlogPage })),
);
const CustomSitePage = lazy(() =>
  import('@/pages/public/CustomSitePage').then((m) => ({ default: m.CustomSitePage })),
);
const AboutPage = lazy(() =>
  import('@/pages/public/AboutPage').then((m) => ({ default: m.AboutPage })),
);
const CareersPage = lazy(() =>
  import('@/pages/public/CareersPage').then((m) => ({ default: m.CareersPage })),
);
const AuthPage = lazy(() => import('@/pages/auth/AuthPage').then((m) => ({ default: m.AuthPage })));
const AuthCallbackPage = lazy(() =>
  import('@/pages/auth/AuthCallbackPage').then((m) => ({ default: m.AuthCallbackPage })),
);
const ShareScorecardPage = lazy(() =>
  import('@/pages/public/ShareScorecardPage').then((m) => ({ default: m.ShareScorecardPage })),
);
const LegalPage = lazy(() =>
  import('@/pages/public/LegalPage').then((m) => ({ default: m.LegalPage })),
);
const CandidatePortalPage = lazy(() =>
  import('@/pages/candidate/CandidatePortalPage').then((m) => ({ default: m.CandidatePortalPage })),
);
const AdminPage = lazy(() =>
  import('@/pages/admin/AdminPage').then((m) => ({ default: m.AdminPage })),
);

// Recruiter workspace (/app/*)
const OverviewPage = lazy(() =>
  import('@/pages/app/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const InterviewsPage = lazy(() =>
  import('@/pages/app/InterviewsPage').then((m) => ({ default: m.InterviewsPage })),
);
const InterviewDetailPage = lazy(() =>
  import('@/pages/app/InterviewDetailPage').then((m) => ({ default: m.InterviewDetailPage })),
);
const InterviewResultsPage = lazy(() =>
  import('@/pages/app/InterviewResultsPage').then((m) => ({ default: m.InterviewResultsPage })),
);
const CandidatesPage = lazy(() =>
  import('@/pages/app/CandidatesPage').then((m) => ({ default: m.CandidatesPage })),
);
const TemplatesPage = lazy(() =>
  import('@/pages/app/TemplatesPage').then((m) => ({ default: m.TemplatesPage })),
);
const BillingPage = lazy(() =>
  import('@/pages/app/BillingPage').then((m) => ({ default: m.BillingPage })),
);
const ProfilePage = lazy(() =>
  import('@/pages/app/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const SettingsPage = lazy(() =>
  import('@/pages/app/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function AdminEntry() {
  const { hash } = useLocation();
  const params = new URLSearchParams(hash.slice(1));
  if (params.has('access_token') || params.has('error_code') || params.has('error'))
    return <AuthCallbackPage />;
  return <AdminPage />;
}

function PagePosition() {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  // CMS and Markdown can supply plain anchors outside the React link components.
  useEffect(() => {
    function followAnchor(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('a[href*="#"]')
          : null;
      if (
        !link ||
        link.hasAttribute('download') ||
        (link.target && link.target !== '_self') ||
        link.origin !== window.location.origin
      )
        return;
      if (!/^#[a-z][a-z0-9_-]*$/i.test(link.hash)) return;
      const id = link.hash.slice(1);
      if (
        link.pathname === '/' &&
        ((document.getElementById(id) && pathname === '/') ||
          /^(top|how-it-works|inside-interview|workspace-tour|capabilities|get-started|sample-answer|sample-scorecard|pricing|faq)$/.test(
            id,
          ))
      ) {
        event.preventDefault();
        navigate(
          { pathname: '/', search: link.search },
          { replace: pathname === '/', state: { homeSection: id } },
        );
        return;
      }
      if (link.pathname !== pathname || link.search !== window.location.search) return;
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
    }
    document.addEventListener('click', followAnchor);
    return () => document.removeEventListener('click', followAnchor);
  }, [navigate, pathname]);
  const previous = useRef(pathname);
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (previous.current !== pathname && !hash && navigation !== 'POP') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    previous.current = pathname;
  }, [pathname, hash, navigation]);
  return null;
}

function RouteFallback() {
  return (
    <div className="fh-route-loading flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--muted)]">
      <span className="font-mono text-[12px] uppercase tracking-[0.12em]">Loading view…</span>
    </div>
  );
}

const HelpPanel = lazy(() =>
  import('@/components/support/Support').then((m) => ({ default: m.Assistant })),
);
function WebsiteHelp() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  if (/^\/(admin|interview|portal)(?:[/.]|$)/.test(pathname) || pathname === '/auth/callback')
    return null;
  const audience = pathname.startsWith('/app')
    ? 'Recruiter'
    : pathname.startsWith('/share')
      ? 'Candidate'
      : 'Visitor';
  return (
    <Suspense fallback={null}>
      <HelpPanel key={audience + user?.id} audience={audience} />
    </Suspense>
  );
}

function RequireAuth() {
  const { isAuthenticated, loading, org, user, supabaseSession } = useAuth();
  const location = useLocation();
  const [dismissed, setDismissed] = useState('');

  if (loading) {
    return (
      <div className="fh-route-loading flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text)]">
        <div className="flex items-center gap-3 font-mono text-[13px] text-[var(--muted)]">
          <span
            className="h-2.5 w-2.5 animate-pulse rounded-full"
            style={{ backgroundColor: 'var(--accent)' }}
          />
          Opening your workspace…
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }

  if (location.pathname === '/app/setup') {
    return (
      <Navigate
        to={workspaceDestination(new URLSearchParams(location.search).get('next'))}
        replace
      />
    );
  }
  const key = JSON.stringify([user?.id, org?.id]);
  return (
    <WorkspaceAgeGate key={user?.id}>
      <Outlet />
      {dismissed !== key &&
        shouldSetUpRecruiter(user, org, supabaseSession?.user.app_metadata?.provider) && (
          <Suspense fallback={null}>
            <RecruiterSetupPage key={key} onDismiss={() => setDismissed(key)} />
          </Suspense>
        )}
    </WorkspaceAgeGate>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter>
          <PagePosition />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public Marketing */}
              <Route path="/" element={<HomePage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/pricing.html" element={<PricingPage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/blog/:slug" element={<BlogPage />} />
              <Route path="/blog.html" element={<BlogPage />} />
              <Route path="/p/:slug" element={<CustomSitePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/about-us" element={<AboutPage />} />
              <Route path="/about.html" element={<AboutPage />} />
              <Route path="/careers" element={<CareersPage />} />
              <Route path="/careers/:orgId" element={<CareersPage />} />
              <Route path="/careers.html" element={<CareersPage />} />
              <Route path="/privacy" element={<LegalPage doc="privacy" />} />
              <Route path="/privacy.html" element={<LegalPage doc="privacy" />} />
              <Route path="/terms" element={<LegalPage doc="terms" />} />
              <Route path="/terms.html" element={<LegalPage doc="terms" />} />

              {/* Auth & Supabase Callback */}
              <Route path="/signin" element={<AuthPage key="signin" />} />
              <Route path="/signup" element={<AuthPage key="signup" />} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />

              {/* Candidate Interview Room (preserves legacy email URLs) */}
              <Route path="/interview" element={<CandidatePortalPage />} />
              <Route path="/interview/:token" element={<CandidatePortalPage />} />
              <Route path="/interview.html" element={<CandidatePortalPage />} />
              <Route path="/portal/profile" element={<CandidateProfilePage />} />
              <Route path="/portal/:token" element={<CandidatePortalPage />} />

              {/* Shared Scorecard */}
              <Route path="/share" element={<ShareScorecardPage />} />
              <Route path="/share/:token" element={<ShareScorecardPage />} />
              <Route path="/share.html" element={<ShareScorecardPage />} />

              {/* Superadmin Operations */}
              <Route path="/admin" element={<AdminEntry />} />
              <Route path="/admin.html" element={<AdminEntry />} />

              {/* Recruiter App */}
              <Route element={<RequireAuth />}>
                <Route path="/app/setup" element={null} />
                <Route path="/app" element={<OverviewPage />} />
                <Route path="/app/interviews" element={<InterviewsPage />} />
                <Route path="/app/interviews/:id" element={<InterviewDetailPage />} />
                <Route path="/app/interviews/:id/results" element={<InterviewResultsPage />} />
                <Route path="/app/candidates" element={<CandidatesPage />} />
                <Route path="/app/templates" element={<TemplatesPage />} />
                <Route path="/app/billing" element={<BillingPage />} />
                <Route path="/app/profile" element={<ProfilePage />} />
                <Route path="/app/settings" element={<SettingsPage />} />
              </Route>
              <Route path="/results.html" element={<Navigate to="/app/interviews" replace />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          <WebsiteHelp />
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
