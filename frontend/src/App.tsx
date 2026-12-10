import { Suspense, lazy, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { shouldSetUpRecruiter, workspaceDestination } from '@/lib/recruiterSetup';
const CandidateProfilePage = lazy(() => import('@/pages/CandidateProfilePage').then(m => ({ default: m.CandidateProfilePage })));
const RecruiterSetupPage = lazy(() => import('@/pages/app/RecruiterSetupPage').then(m => ({ default: m.RecruiterSetupPage })));
const HomePage = lazy(() => import('@/pages/HomePage').then(m => ({ default: m.HomePage })));

const PricingPage = lazy(() =>
  import('@/pages/PricingPage').then((m) => ({ default: m.PricingPage })),
);
const BlogPage = lazy(() => import('@/pages/BlogPage').then((m) => ({ default: m.BlogPage })));
const AboutPage = lazy(() => import('@/pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const CareersPage = lazy(() =>
  import('@/pages/CareersPage').then((m) => ({ default: m.CareersPage })),
);
const AuthPage = lazy(() => import('@/pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const AuthCallbackPage = lazy(() =>
  import('@/pages/AuthCallbackPage').then((m) => ({ default: m.AuthCallbackPage })),
);
const ShareScorecardPage = lazy(() =>
  import('@/pages/ShareScorecardPage').then((m) => ({ default: m.ShareScorecardPage })),
);
const LegalPage = lazy(() => import('@/pages/LegalPage').then((m) => ({ default: m.LegalPage })));
const CandidatePortalPage = lazy(() =>
  import('@/pages/CandidatePortalPage').then((m) => ({ default: m.CandidatePortalPage })),
);
const AdminPage = lazy(() => import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })));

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
const ProfilePage = lazy(() => import('@/pages/app/ProfilePage').then(m => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() =>
  import('@/pages/app/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--muted)]">
      <span className="font-mono text-[12px] uppercase tracking-[0.12em]">Loading view…</span>
    </div>
  );
}

function RequireAuth() {
  const { isAuthenticated, loading, org, user, supabaseSession } = useAuth();
  const location = useLocation();
  const [dismissed, setDismissed] = useState('');

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text)]">
        <div className="flex items-center gap-3 font-mono text-[13px] text-[var(--muted)]">
          <span
            className="h-2.5 w-2.5 animate-pulse rounded-full"
            style={{ backgroundColor: 'var(--accent)' }}
          />
          Verifying workspace session...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }

  if (location.pathname === '/app/setup') {
    return <Navigate to={workspaceDestination(new URLSearchParams(location.search).get('next'))} replace />;
  }
  const key = JSON.stringify([user?.id, org?.id]);
  return <><Outlet />{dismissed !== key && shouldSetUpRecruiter(user, org, supabaseSession?.user.app_metadata?.provider) &&
    <Suspense fallback={null}><RecruiterSetupPage key={key} onDismiss={() => setDismissed(key)} /></Suspense>}</>;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public Marketing */}
              <Route path="/" element={<HomePage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/pricing.html" element={<PricingPage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/blog/:slug" element={<BlogPage />} />
              <Route path="/blog.html" element={<BlogPage />} />
              <Route path="/about" element={<AboutPage />} />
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
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/admin.html" element={<AdminPage />} />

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
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
