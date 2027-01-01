import { suggestions, updateSettings } from '@/lib/devices';
import { PrivacyFooter } from '@/components/layout/PrivacyLink';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  CreditCard,
  LayoutDashboard,
  Layers,
  Settings,
  Users,
  Inbox,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  X,
} from 'lucide-react';
import { ResponsesDrawer } from '@/components/app/candidates/ResponsesDrawer';
import BranchedMenu, { type BranchedMenuGroup } from '@/components/reactbits/BranchedMenu';

import { MagicBentoGroup, MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { dashboardRead } from '@/lib/api';
import { Brand } from './Brand';

interface RecruiterShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

const WORKSPACE_NAV_GROUPS = [
  {
    label: 'Hiring',
    children: [
      { value: '/app', label: 'Overview', icon: <LayoutDashboard size={16} aria-hidden="true" /> },
      {
        value: '/app/interviews',
        label: 'Interviews',
        icon: <Briefcase size={16} aria-hidden="true" />,
      },
      {
        value: '/app/candidates',
        label: 'Candidates',
        icon: <Users size={16} aria-hidden="true" />,
      },
      {
        value: '/app/templates',
        label: 'Templates',
        icon: <Layers size={16} aria-hidden="true" />,
      },
    ],
  },
  {
    label: 'Workspace',
    children: [
      {
        value: '/app/billing',
        label: 'Billing & credits',
        icon: <CreditCard size={16} aria-hidden="true" />,
      },
      {
        value: '/app/settings',
        label: 'Settings',
        icon: <Settings size={16} aria-hidden="true" />,
      },
    ],
  },
] satisfies BranchedMenuGroup[];

function resolveActiveWorkspaceRoute(pathname: string): string {
  if (pathname === '/app/profile') return '/app/profile';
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
  const { isAuthenticated, loading, user, org, signOut, token } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  useEffect(() => {
    if (
      token &&
      suggestions(token) &&
      /^\/app\/(interviews|candidates|templates|billing|settings)$/.test(location.pathname)
    )
      localStorage.setItem('fh.last.' + token, location.pathname);
  }, [token, location.pathname]);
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

  useEffect(() => {
    if (!mobileOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        document.getElementById('workspace-menu-button')?.focus();
      }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [mobileOpen]);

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
    let active = true;
    dashboardRead<{ creditsRemaining?: number }>('/billing/balance')
      .then((res) => {
        if (active && typeof res?.creditsRemaining === 'number') {
          setCredits(res.creditsRemaining);
        }
      })
      .catch(() => {});
    dashboardRead<{ total: number }>('/org/responses?view=overview')
      .then((res) => {
        if (active && typeof res?.total === 'number') setResponsesCount(res.total);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, location.pathname]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text)]">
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

  const displayUserName =
    user?.fullName || user?.full_name || user?.email?.split('@')[0] || 'Recruiter';

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 px-2 py-2 no-underline"
            style={{ color: 'var(--text)' }}
          >
            <Brand />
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
        <MagicBentoPanel tone="subtle" className="mt-4" bodyClassName="px-3 py-3" radius={10}>
          <p className="truncate text-sm font-semibold text-[var(--text)]">
            {org?.name || 'Hiring Workspace'}
          </p>
          <div className="mt-1 flex items-center justify-between font-mono text-xs text-[var(--muted)]">
            <span className="uppercase">{(org?.plan || 'free_trial').replace(/_/g, ' ')}</span>
            <span>{credits !== null ? `${credits} credits` : 'Credits unavailable'}</span>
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
          indent={32}
          trunk={14}
          radius={8}
          lineWidth={1.5}
          fontSize={14}
          drawDuration={400}
          foldDuration={300}
        />
      </div>

      <div className="space-y-2 border-t border-[var(--border)] pt-4">
        <div className="px-2">
          <p className="truncate text-[13px] font-semibold text-[var(--text)]">{displayUserName}</p>
          <p className="truncate font-mono text-xs text-[var(--muted)]">{user?.email}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              toggleTheme();
              const theme = isDark ? 'light' : 'dark';
              localStorage.setItem('flexhire_theme_pref', theme);
              if (token) void updateSettings(token, { theme }).catch(() => {});
            }}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] font-medium text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="r1-workspace flex min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar */}
      {sidebarOpen && (
        <aside className="hidden w-64 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] lg:block">
          <div className="sticky top-0 h-screen overflow-y-auto">{navContent}</div>
        </aside>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (Mobile nav toggle + Desktop sidebar toggle + Header) */}
        <header className="lg:sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-6">
          <div className="fh-workspace-bar">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen((p) => !p)}
                id="workspace-menu-button"
                aria-controls={mobileOpen ? 'workspace-menu' : undefined}
                aria-label={mobileOpen ? 'Close workspace menu' : 'Open workspace menu'}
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
                  className="hidden h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px] font-medium text-[var(--text)] transition-colors hover:border-[var(--border-strong)] lg:inline-flex"
                >
                  <PanelLeftOpen size={16} />
                  <span>Workspace</span>
                </button>
              )}
              <div className="min-w-0">
                <h1 className="font-display text-[24px] leading-[1.1] text-[var(--text)] sm:text-[32px]">
                  {title}
                </h1>
                {subtitle && <p className="mt-1 text-[13px] text-[var(--muted)]">{subtitle}</p>}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              title="Responses"
              className="r1-btn-secondary fh-inbox"
            >
              <Inbox aria-hidden="true" size={16} />
              <span className="sr-only sm:not-sr-only">Responses</span>
              {responsesCount !== null && responsesCount > 0 && (
                <span
                  className="rounded-full px-1.5 py-0.5 font-mono text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-tint)',
                    color: 'var(--accent)',
                  }}
                >
                  {responsesCount}
                </span>
              )}
            </button>
            {actions && <div className="fh-page-actions">{actions}</div>}
            <Link
              to="/app/profile"
              aria-label="My profile"
              title={user?.email || 'My profile'}
              className="inline-flex h-10 max-w-[160px] items-center justify-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-1 sm:px-3 text-[13px] font-medium text-[var(--text)] no-underline transition-colors hover:border-[var(--border-strong)]"
            >
              <span className="fh-avatar">{displayUserName.slice(0, 1).toUpperCase()}</span>
              <span className="hidden sm:block min-w-0 truncate">{displayUserName}</span>
            </Link>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            id="workspace-menu"
            className="border-b border-[var(--border)] bg-[var(--surface)] lg:hidden"
          >
            {navContent}
          </div>
        )}

        {!mobileOpen && (
          <nav className="fh-hiring-tabs" aria-label="Hiring">
            {WORKSPACE_NAV_GROUPS[0].children.map(({ value, label, icon }) => (
              <Link
                to={value}
                key={value}
                aria-current={
                  resolveActiveWorkspaceRoute(location.pathname) === value ? 'page' : undefined
                }
              >
                {icon}
                {label}
              </Link>
            ))}
          </nav>
        )}

        <main className="r1-workspace-body flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <MagicBentoGroup>{children}</MagicBentoGroup>
        </main>
        <PrivacyFooter />
      </div>

      <ResponsesDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCountChange={setResponsesCount}
      />
    </div>
  );
}
