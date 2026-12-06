import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Briefcase01Icon,
  CreditCardIcon,
  DashboardSquare01Icon,
  Layers01Icon,
  Settings02Icon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons';
import { Inbox, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from 'lucide-react';
import { ResponsesDrawer } from '@/components/app/ResponsesDrawer';
import BranchedMenu, { type BranchedMenuGroup } from '@/components/reactbits/BranchedMenu';
import GlitchText from '@/components/reactbits/GlitchText';
import GradientText from '@/components/reactbits/GradientText';
import { MagicBentoGroup, MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { apiFetch } from '@/lib/api';

interface RecruiterShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

const WORKSPACE_NAV_GROUPS: BranchedMenuGroup[] = [
  {
    label: 'Hiring Pipeline',
    children: [
      { value: '/app', label: 'Overview', icon: DashboardSquare01Icon },
      { value: '/app/interviews', label: 'Interviews', icon: Briefcase01Icon },
      { value: '/app/candidates', label: 'Candidates', icon: UserGroupIcon },
      { value: '/app/templates', label: 'Templates & Bank', icon: Layers01Icon },
    ],
  },
  {
    label: 'Usage & Workspace',
    children: [
      { value: '/app/billing', label: 'Billing & Credits', icon: CreditCardIcon },
      { value: '/app/settings', label: 'Team & Settings', icon: Settings02Icon },
    ],
  },
];

function resolveActiveWorkspaceRoute(pathname: string): string {
  if (pathname === '/app') return '/app';
  const candidateRoutes = [
    '/app/interviews',
    '/app/candidates',
    '/app/templates',
    '/app/billing',
    '/app/settings',
  ];
  return candidateRoutes.find((r) => pathname.startsWith(r)) || '/app';
}

const SIDEBAR_STORAGE_KEY = 'r1_workspace_sidebar_open';

export function RecruiterShell({ title, subtitle, actions, children }: RecruiterShellProps) {
  const { isAuthenticated, loading, user, org, signOut } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [credits, setCredits] = useState<number | null>(org?.included_interviews ?? null);
  const [responsesCount, setResponsesCount] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const toggleSidebar = (next?: boolean) => {
    setSidebarOpen((prev) => {
      const value = typeof next === 'boolean' ? next : !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, value ? '1' : '0');
      } catch {
        // Ignore storage errors in private browsing contexts
      }
      return value;
    });
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    apiFetch<{ creditsRemaining?: number }>('/billing/balance')
      .then((res) => {
        if (typeof res?.creditsRemaining === 'number') {
          setCredits(res.creditsRemaining);
        }
      })
      .catch(() => {});
    apiFetch<Array<unknown>>('/org/responses')
      .then((res) => {
        if (Array.isArray(res)) setResponsesCount(res.length);
      })
      .catch(() => {});
  }, [isAuthenticated, location.pathname]);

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

  const displayUserName =
    user?.fullName || user?.full_name || user?.email?.split('@')[0] || 'Recruiter';

  const handleSignOut = async () => {
    await signOut();
    navigate('/signin', { replace: true });
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 px-2 py-1.5 no-underline"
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
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
              />
              R1
            </span>
            <GradientText
              colors={['#ffffff', '#f43f5e', '#000000']}
              animationSpeed={4}
              variant="conic"
              glow={0.4}
              className="font-display text-[22px] leading-none"
            >
              RoundOne
            </GradientText>
          </Link>

          <button
            type="button"
            onClick={() => toggleSidebar(false)}
            aria-label="Minimize workspace sidebar"
            title="Minimize workspace"
            className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] lg:inline-flex"
          >
            <PanelLeftClose size={15} />
          </button>
        </div>

        {/* Organization Pill */}
        <MagicBentoPanel tone="subtle" className="mt-4" bodyClassName="px-3 py-2.5" radius={10}>
          <p className="truncate py-0.5 text-[13px] font-semibold text-[var(--text)]">
            <GlitchText
              inline
              mode="rgb"
              speed={0.45}
              intensity={0.35}
              offset={2}
              pauseBetween={2.8}
              className="font-sans text-[13px] font-semibold leading-none"
            >
              {org?.name || 'Hiring Workspace'}
            </GlitchText>
          </p>
          <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-[var(--muted)]">
            <span className="uppercase">{(org?.plan || 'free_trial').replace(/_/g, ' ')}</span>
            <span>{credits !== null ? `${credits} credits` : '—'}</span>
          </div>
        </MagicBentoPanel>

        <BranchedMenu
          aria-label="Workspace navigation"
          className="mt-5"
          items={WORKSPACE_NAV_GROUPS}
          defaultOpen={[0, 1]}
          activeValue={resolveActiveWorkspaceRoute(location.pathname)}
          onSelect={(value) => {
            setMobileOpen(false);
            navigate(value);
          }}
          color="var(--text)"
          mutedColor="var(--muted)"
          accentColor="var(--accent)"
          activeBg="var(--accent-tint)"
          lineColor="var(--border-strong)"
          width="100%"
          rowHeight={36}
          indent={38}
          trunk={14}
          radius={10}
          lineWidth={1.5}
          fontSize={14}
          drawDuration={400}
          foldDuration={300}
        />
      </div>

      <div className="space-y-2 border-t border-[var(--border)] pt-4">
        <div className="px-2">
          <p className="truncate text-[13px] font-semibold text-[var(--text)]">
            <GlitchText
              inline
              mode="rgb"
              speed={0.45}
              intensity={0.32}
              offset={2}
              pauseBetween={2.8}
              className="font-sans text-[13px] font-semibold leading-none"
            >
              {displayUserName}
            </GlitchText>
          </p>
          <p className="truncate font-mono text-[11px] text-[var(--muted)]">{user?.email}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-[38px] flex-1 items-center justify-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] font-medium text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar */}
      {sidebarOpen && (
        <aside className="hidden w-[252px] shrink-0 border-r border-[var(--border)] bg-[var(--surface)] lg:block">
          <div className="sticky top-0 h-screen overflow-y-auto">{navContent}</div>
        </aside>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (Mobile nav toggle + Desktop sidebar toggle + Header) */}
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 xl:flex-nowrap">
            <div className="flex min-w-0 items-center gap-3 xl:flex-1">
              <button
                type="button"
                onClick={() => setMobileOpen((p) => !p)}
                aria-label="Toggle workspace menu"
                aria-expanded={mobileOpen}
                className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)] lg:hidden"
              >
                {mobileOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={() => toggleSidebar(true)}
                  aria-label="Open workspace sidebar"
                  aria-expanded={false}
                  title="Open workspace"
                  className="hidden h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px] font-medium text-[var(--text)] transition-colors hover:border-[var(--border-strong)] lg:inline-flex"
                >
                  <PanelLeftOpen size={16} />
                  <span>Workspace</span>
                </button>
              )}
              <div className="min-w-0">
                <h1 className="truncate font-display text-[28px] leading-[1.1] text-[var(--text)] sm:text-[32px]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-0.5 truncate text-[13px] text-[var(--muted)]">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 xl:shrink-0 xl:flex-nowrap">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="r1-btn-secondary h-[38px] px-3 text-[13px]"
              >
                <Inbox className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Responses</span>
                {responsesCount !== null && (
                  <span
                    className="rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-tint)',
                      color: 'var(--accent)',
                    }}
                  >
                    {responsesCount}
                  </span>
                )}
              </button>
              {actions}
              <Link
                to="/app/settings"
                title={user?.email || 'Account settings'}
                className="hidden sm:inline-flex h-[38px] max-w-[180px] items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] font-medium text-[var(--text)] no-underline transition-colors hover:border-[var(--border-strong)]"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: 'var(--status-green-text)' }}
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate">
                  <GlitchText
                    inline
                    mode="rgb"
                    speed={0.45}
                    intensity={0.35}
                    offset={2}
                    pauseBetween={2.8}
                    className="font-sans text-[13px] font-medium leading-none"
                  >
                    {displayUserName}
                  </GlitchText>
                </span>
              </Link>
            </div>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="border-b border-[var(--border)] bg-[var(--surface)] lg:hidden">
            {navContent}
          </div>
        )}

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <MagicBentoGroup>{children}</MagicBentoGroup>
        </main>
      </div>

      <ResponsesDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCountChange={setResponsesCount}
      />
    </div>
  );
}
