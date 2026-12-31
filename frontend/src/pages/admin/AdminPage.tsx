import { PrivacyFooter } from '@/components/layout/PrivacyLink';
import { LoginHistory } from './LoginHistory';
import { FlexHireIcon } from '@/components/layout/BrandMark';
import { SupportInbox } from '@/components/support/Support';
import { IncidentCenter } from './incidents/IncidentCenter';
import { ProjectTree } from './ProjectTree';
import { LifeBuoy, ShieldAlert, Network } from 'lucide-react';
import { AdminCode, AdminTeam } from '@/components/admin/AdminAccess';
import { Link } from 'react-router-dom';
import {
  Activity,
  Coins,
  FileText,
  History,
  LogOut,
  Moon,
  RefreshCw,
  Server,
  UserPlus,
  Sun,
  Users,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { CmsContentStudio } from '@/components/admin/CmsContentStudio';
import { MagicBentoGroup } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import { ADMIN_TOKEN_KEY } from './session';
import { type AdminTab } from './types';
import { SignIn } from './SignIn';
import { Overview } from './Overview';
import { UsersPanel } from './UsersPanel';
import { Billing } from './Billing';
import { SystemSettings } from './SystemSettings';
import { useAdminConsole } from './useAdminConsole';
export function AdminPage() {
  const model = useAdminConsole();
  const {
    adminToken,
    challenge,
    clearAdminSession,
    setChallenge,
    setAdminToken,
    verifiedToken,
    adminUser,
    tab,
    refreshTeam,
    loadConsoleTab,
    loadingData,
    statsData,
    setUserSearch,
    setUserStatusFilter,
    toggleTheme,
    isDark,
    setTab,
    notice,
    setNotice,
    teamRevision,
    resources,
    pages,
  } = model;

  if (adminToken && challenge?.token === adminToken)
    return (
      <AdminCode
        token={adminToken}
        owner={challenge.owner}
        onCancel={clearAdminSession}
        onVerified={(token) => {
          localStorage.setItem(ADMIN_TOKEN_KEY, token);
          setChallenge(null);
          setAdminToken(token);
        }}
      />
    );
  if (adminToken && verifiedToken !== adminToken)
    return (
      <main className="r1-container py-12" role="status">
        Verifying admin access…
      </main>
    );

  if (!adminToken) {
    return <SignIn model={model} />;
  }

  // Authenticated SuperAdmin workspace
  const { isOwner } = model;
  const pendingAccounts = Number(statsData?.users.pending || 0);
  const allTabs: Array<{ id: AdminTab; label: string; icon: typeof Activity }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'tree', label: 'Project tree', icon: Network },
    { id: 'team', label: 'Team', icon: UserPlus },
    { id: 'users', label: 'Accounts', icon: Users },
    { id: 'history', label: 'Login history', icon: History },
    { id: 'billing', label: 'Billing', icon: Coins },
    { id: 'cms', label: 'Content', icon: FileText },
    { id: 'support', label: 'Support', icon: LifeBuoy },
    { id: 'incidents', label: 'Incidents', icon: ShieldAlert },
    { id: 'system', label: 'System', icon: Server },
  ];
  const TABS = allTabs.filter(
    (item) =>
      isOwner ||
      item.id === 'cms' ||
      item.id === 'tree' ||
      (adminUser?.permission === 'administrator' &&
        ['users', 'billing', 'support'].includes(item.id)),
  );

  return (
    <div className="fh-admin flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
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
              <FlexHireIcon />
              <span className="font-display text-[18px] sm:text-[21px]">
                Admin<span className="hidden sm:inline"> workspace</span>
              </span>
            </Link>
            {adminUser?.admin_uid && (
              <span className="hidden rounded-[6px] border border-[var(--border)] px-2 py-1 font-mono text-xs text-[var(--muted)] sm:inline">
                {adminUser.permission} · {adminUser.admin_uid}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                ['incidents', 'support', 'history', 'tree'].includes(tab)
                  ? refreshTeam((n) => n + 1)
                  : void loadConsoleTab(tab, adminToken)
              }
              aria-label="Refresh admin view"
              className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
            >
              <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await apiFetch('/api/admin/auth/logout', {
                    method: 'POST',
                    tokenOverride: adminToken,
                    signal: AbortSignal.timeout(8000),
                  });
                } finally {
                  clearAdminSession();
                }
              }}
              aria-label="Sign out"
              className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-medium"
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
              hoverEffect="none"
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

      <main className={tab === 'tree' ? 'w-full min-w-0 flex-1' : 'r1-container flex-1 py-8'}>
        {tab === 'tree' ? (
          <ProjectTree key={teamRevision} token={adminToken} user={adminUser} />
        ) : (
          <>
            <div className="fh-admin-heading">
              <h1 key={tab} className="r1-operations-title">
                {TABS.find((item) => item.id === tab)?.label}
              </h1>
              {isOwner && tab === 'overview' && (
                <div role="group" aria-label="Quick actions" className="fh-admin-actions">
                  <button
                    type="button"
                    className={pendingAccounts ? 'r1-btn-secondary' : 'r1-btn-primary'}
                    onClick={() => setTab('team')}
                  >
                    <UserPlus size={17} /> Manage team
                  </button>
                  <button
                    type="button"
                    className="r1-btn-secondary"
                    onClick={() => setTab('support')}
                  >
                    <LifeBuoy size={17} /> Support inbox
                  </button>
                  <button
                    type="button"
                    className={pendingAccounts ? 'r1-btn-primary' : 'r1-btn-secondary'}
                    onClick={() => {
                      setUserSearch('');
                      setUserStatusFilter(pendingAccounts ? 'pending_approval' : 'all');
                      setTab('users');
                    }}
                  >
                    <Users size={17} />
                    {pendingAccounts ? 'Review pending (' + pendingAccounts + ')' : 'View accounts'}
                  </button>
                </div>
              )}
            </div>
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
                  <button
                    type="button"
                    onClick={() => setNotice(null)}
                    className="font-mono text-xs"
                  >
                    Close
                  </button>
                </div>
              )}

              {tab === 'support' && (isOwner || adminUser?.permission === 'administrator') && (
                <SupportInbox token={adminToken} revision={teamRevision} />
              )}
              {isOwner && tab === 'incidents' && (
                <IncidentCenter token={adminToken} revision={teamRevision} />
              )}
              {isOwner && tab === 'history' && (
                <LoginHistory key={teamRevision} token={adminToken} onExpired={clearAdminSession} />
              )}
              {isOwner && tab === 'team' && (
                <AdminTeam token={adminToken} revision={teamRevision} />
              )}
              {tab === 'overview' && loadingData && !statsData && (
                <p role="status" className="text-sm text-[var(--muted)]">
                  Loading overview…
                </p>
              )}
              <Overview model={model} />

              <UsersPanel model={model} />

              <Billing model={model} />

              {tab === 'cms' && (
                <CmsContentStudio
                  mainPages={model.mainPages}
                  loading={model.loadingData}
                  adminToken={adminToken}
                  resources={resources}
                  pages={pages}
                  onRefresh={() => void loadConsoleTab('cms', adminToken)}
                  onNotice={setNotice}
                />
              )}

              <SystemSettings model={model} />
            </MagicBentoGroup>
          </>
        )}
      </main>
      <PrivacyFooter />
    </div>
  );
}

export default AdminPage;
