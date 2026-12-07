import { useEffect, useState, type FormEvent } from 'react';
import { Delete02Icon, SentIcon, UserRemove01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Code2,
  Copy,
  ExternalLink,
  KeyRound,
  Send,
  Trash2,
  Users,
  Webhook,
} from 'lucide-react';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import SwipeRow from '@/components/reactbits/SwipeRow';
import { useAuth } from '@/contexts/AuthContext';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type { OrgCustomProblem } from '@/types/app';

interface TeamMember {
  id: string;
  email: string;
  full_name: string;
  org_role: string;
}

interface TeamInvite {
  id: string;
  email: string;
  org_role: string;
  expires_at: string;
}

interface WebhookItem {
  id: string;
  name: string;
  url: string;
  events: string;
  last_status?: number | null;
}

interface WebhookDelivery {
  id: string;
  webhook_id: string;
  event: string;
  status_code?: number;
  success?: number | boolean;
  duration_ms?: number;
  created_at?: string;
}

export function SettingsPage() {
  useDocumentHead({
    title: 'Team, Keys & Settings — RoundOne AI',
    description:
      'Manage organization profile, BYOK Gemini key vault, team roles, ATS webhooks, and custom coding problems.',
  });

  const { org, refreshMe } = useAuth();

  // Company profile
  const [companyName, setCompanyName] = useState(org?.name || '');
  const [website, setWebsite] = useState(org?.website || '');
  const [industry, setIndustry] = useState(org?.industry || 'Technology');
  const [companySize, setCompanySize] = useState('11-50');
  const [country, setCountry] = useState('India');

  // BYOK
  const [keyStatus, setKeyStatus] = useState<{
    configured: boolean;
    masked?: string;
    defaultFallbackAvailable?: boolean;
  } | null>(null);
  const [geminiKey, setGeminiKey] = useState('');

  // Team
  const [currentUserRole, setCurrentUserRole] = useState('owner');
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('recruiter');
  const [acceptToken, setAcceptToken] = useState('');

  // Webhooks
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [whName, setWhName] = useState('ATS Webhook');
  const [whUrl, setWhUrl] = useState('');

  // Custom Coding & SQL Problems
  const [customProblems, setCustomProblems] = useState<OrgCustomProblem[]>([]);
  const [cpTitle, setCpTitle] = useState('');
  const [cpDifficulty, setCpDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [cpDesc, setCpDesc] = useState('');
  const [cpFnJs, setCpFnJs] = useState('solve');
  const [cpFnPy, setCpFnPy] = useState('solve');
  const [cpStarterJs, setCpStarterJs] = useState(
    'function solve(nums, k) {\n  // TODO: Implement\n  return null;\n}',
  );
  const [cpStarterPy, setCpStarterPy] = useState(
    'def solve(nums, k):\n    # TODO: Implement\n    return None',
  );
  const [cpStarterSql, setCpStarterSql] = useState(
    'SELECT name, salary FROM employees ORDER BY salary DESC;',
  );
  const [cpTestCases, setCpTestCases] = useState(
    '[{"type":"public","input":[[1,2,3],3],"expected":6},{"type":"hidden","input":[[5,5],10],"expected":10}]',
  );

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = () => {
    apiFetch<{ configured: boolean; masked?: string; defaultFallbackAvailable?: boolean }>(
      '/org/provider-key',
    )
      .then((res) => setKeyStatus(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
    apiFetch<{ currentUserRole?: string; members: TeamMember[]; invites: TeamInvite[] }>(
      '/org/team',
    )
      .then((res) => {
        setCurrentUserRole(res.currentUserRole || 'owner');
        setMembers(res.members || []);
        setInvites(res.invites || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
    apiFetch<{ webhooks: WebhookItem[] }>('/org/webhooks')
      .then((res) => setWebhooks(res.webhooks || []))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
    apiFetch<{ deliveries: WebhookDelivery[] }>('/org/webhooks/deliveries')
      .then((res) => setDeliveries(res.deliveries || []))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
    apiFetch<{ problems: OrgCustomProblem[] }>('/org/problems')
      .then((res) => setCustomProblems(res.problems || []))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'));
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (org) {
      setCompanyName(org.name || '');
      setWebsite(org.website || '');
      setIndustry(org.industry || 'Technology');
    }
  }, [org]);

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch('/auth/company-profile', {
        method: 'POST',
        body: JSON.stringify({ companyName, website, industry, companySize, country }),
      });
      await refreshMe();
      setNotice('Organization profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update organization.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveKey = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ masked?: string }>('/org/provider-key', {
        method: 'POST',
        body: JSON.stringify({ provider: 'gemini', apiKey: geminiKey.trim() }),
      });
      setGeminiKey('');
      setKeyStatus({ configured: true, masked: res.masked });
      setNotice('Gemini API key validated and encrypted (AES-256-GCM).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Key validation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteKey = async () => {
    await apiFetch('/org/provider-key', { method: 'DELETE' });
    setKeyStatus({ configured: false });
    setNotice('Stored BYOK key removed.');
  };

  const handleInviteMember = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ signupUrl?: string }>('/org/team/invite', {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail.trim(), org_role: inviteRole }),
      });
      setInviteEmail('');
      setNotice(
        res.signupUrl
          ? `Team invite created. Share URL: ${window.location.origin}/signup${res.signupUrl.replace('/?', '?')}`
          : 'Team invite created.',
      );
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed.');
    }
  };

  const handleAcceptInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!acceptToken.trim()) return;
    setError('');
    setNotice('');
    try {
      await apiFetch('/org/team/accept', {
        method: 'POST',
        body: JSON.stringify({ inviteToken: acceptToken.trim() }),
      });
      setAcceptToken('');
      await refreshMe();
      loadAll();
      setNotice('Joined invited organization workspace cleanly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite acceptance failed.');
    }
  };

  const handleRemoveTeam = async (targetId: string, skipConfirm = false) => {
    if (!skipConfirm && !window.confirm('Remove this team member or revoke invite?')) return;
    setError('');
    try {
      await apiFetch(`/org/team/${encodeURIComponent(targetId)}`, { method: 'DELETE' });
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove member.');
      loadAll();
    }
  };

  const handleCreateWebhook = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ webhook: WebhookItem & { secret?: string } }>('/org/webhooks', {
        method: 'POST',
        body: JSON.stringify({ name: whName, url: whUrl }),
      });
      setWhUrl('');
      setNotice(`Webhook saved cleanly. Signing secret: ${res.webhook?.secret || '(hidden)'}`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Webhook creation failed.');
    }
  };

  const handleTestWebhook = async (webhookId: string) => {
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{
        success: boolean;
        delivery?: { statusCode?: number; durationMs?: number; responseBody?: string };
      }>(`/org/webhooks/${encodeURIComponent(webhookId)}/test`, { method: 'POST' });
      setNotice(
        res.success
          ? `Webhook ping delivered (HTTP ${res.delivery?.statusCode || 200}, ${res.delivery?.durationMs || 0}ms).`
          : `Webhook test failed (HTTP ${res.delivery?.statusCode || 0}).`,
      );
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Webhook test failed.');
    }
  };

  const handleCreateCustomProblem = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    let parsedCases: unknown[];
    try {
      parsedCases = JSON.parse(cpTestCases);
      if (!Array.isArray(parsedCases) || parsedCases.length === 0) {
        throw new Error('Provide a non-empty JSON array of test cases.');
      }
    } catch (err) {
      setError(err instanceof Error ? `Invalid test cases JSON: ${err.message}` : 'Invalid JSON.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch<{ problem: OrgCustomProblem }>('/org/problems', {
        method: 'POST',
        body: JSON.stringify({
          title: cpTitle.trim(),
          difficulty: cpDifficulty,
          description: cpDesc.trim(),
          function_name_js: cpFnJs.trim() || 'solve',
          function_name_py: cpFnPy.trim() || 'solve',
          starter_js: cpStarterJs,
          starter_py: cpStarterPy,
          starter_sql: cpStarterSql,
          test_cases: parsedCases,
        }),
      });
      setCpTitle('');
      setCpDesc('');
      setNotice(`Custom coding problem "${res.problem.title}" added to Role Wizard.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save problem.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWebhook = async (webhookId: string) => {
    setError('');
    try {
      await apiFetch(`/org/webhooks/${encodeURIComponent(webhookId)}`, {
        method: 'DELETE',
      });
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove webhook.');
      loadAll();
    }
  };

  const handleDeleteProblem = async (problemId: string, skipConfirm = false) => {
    if (!skipConfirm && !window.confirm('Delete this custom coding problem?')) return;
    try {
      await apiFetch(`/org/problems/${encodeURIComponent(problemId)}`, { method: 'DELETE' });
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete custom problem.');
      loadAll();
    }
  };

  const careersUrl = org?.id ? `${window.location.origin}/careers/${org.id}` : '';

  return (
    <RecruiterShell
      title="Workspace settings"
      subtitle="Manage your team, provider keys, integrations, and coding problems."
    >
      {error && (
        <div
          className="mb-5 rounded-[8px] border px-4 py-3 text-[14px]"
          style={{
            borderColor: 'var(--status-red-text)',
            backgroundColor: 'var(--status-red-bg)',
            color: 'var(--status-red-text)',
          }}
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          className="mb-5 rounded-[8px] border px-4 py-3 text-[14px]"
          style={{
            borderColor: 'var(--status-green-text)',
            backgroundColor: 'var(--status-green-bg)',
            color: 'var(--status-green-text)',
          }}
        >
          {notice}
        </div>
      )}

      <MagicBento
        className="mb-6"
        columns={4}
        minCellWidth={180}
        rowHeight={108}
        autoHeight
        interactive
        enableTilt
        intro={false}
        textAutoHide={false}
        gap={12}
        radius={12}
        items={[
          {
            id: 'set-byok',
            label: 'AES-256-GCM Vault',
            title: keyStatus?.configured ? 'BYOK Key Active' : 'Managed Default Key',
            description: keyStatus?.configured
              ? `Key ${keyStatus.masked || 'encrypted'} stored`
              : 'Add a customer-owned Gemini key below',
          },
          {
            id: 'set-team',
            label: 'RBAC Roster',
            title: `${members.length} Active Member${members.length === 1 ? '' : 's'}`,
            description: `${invites.length} pending invite${invites.length === 1 ? '' : 's'} · Role: ${currentUserRole}`,
          },
          {
            id: 'set-webhooks',
            label: 'ATS Webhooks',
            title: `${webhooks.length} Endpoint${webhooks.length === 1 ? '' : 's'}`,
            description: `${deliveries.length} recent webhook delivery log${deliveries.length === 1 ? '' : 's'}`,
          },
          {
            id: 'set-problems',
            label: 'Org Problem Bank',
            title: `${customProblems.length} Custom Challenge${customProblems.length === 1 ? '' : 's'}`,
            description: 'JS, Python & SQL test harnesses authored privately',
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Org Profile & Careers Portal */}
        <MagicBentoPanel as="form" onSubmit={handleSaveOrg} bodyClassName="space-y-4 p-6" radius={12}>
          <h2 className="font-sans text-[17px] font-semibold text-[var(--text)]">
            Organization &amp; Public Careers Portal
          </h2>
          <div>
            <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
              Organization Name
            </label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Website
              </label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://company.com"
                className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Industry
              </label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Team Size
              </label>
              <input
                type="text"
                value={companySize}
                onChange={(e) => setCompanySize(e.target.value)}
                className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Country
              </label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="mt-1 h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
              />
            </div>
          </div>

          {careersUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-[12px]">
              <span className="min-w-0 flex-1 truncate text-[var(--muted)]">{careersUrl}</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(careersUrl);
                    setNotice('Copied public careers portal URL.');
                  }}
                  className="inline-flex shrink-0 items-center gap-1 text-[var(--text)]"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
                <a
                  href={careersUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 text-[var(--accent)] no-underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open
                </a>
              </div>
            </div>
          )}

          <button type="submit" disabled={busy} className="r1-btn-primary text-[14px]">
            Save profile
          </button>
        </MagicBentoPanel>

        {/* BYOK API Vault */}
        <MagicBentoPanel as="form" onSubmit={handleSaveKey} bodyClassName="space-y-4 p-6" radius={12}>
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 font-sans text-[17px] font-semibold text-[var(--text)]">
              <KeyRound className="h-4 w-4 text-[var(--accent)]" />
              BYOK Gemini Vault (AES-256-GCM)
            </h2>
            {keyStatus?.configured ? (
              <span className="font-mono text-[12px]" style={{ color: 'var(--status-green-text)' }}>
                Active ({keyStatus.masked})
              </span>
            ) : (
              <span className="font-mono text-[11px] text-[var(--muted)]">
                {keyStatus?.defaultFallbackAvailable ? 'Platform default key active' : 'Simulated fallback'}
              </span>
            )}
          </div>
          <p className="text-[14px] text-[var(--muted)]">
            Validate and store your own Gemini API key encrypted at rest inside your organization
            vault.
          </p>
          <input
            type="password"
            value={geminiKey}
            onChange={(e) => setGeminiKey(e.target.value)}
            placeholder="AIza..."
            required
            className="h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[14px]"
          />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="r1-btn-primary text-[14px]">
              Validate &amp; encrypt key
            </button>
            {keyStatus?.configured && (
              <button type="button" onClick={handleDeleteKey} className="r1-btn-secondary text-[14px]">
                Revoke key
              </button>
            )}
          </div>
        </MagicBentoPanel>

        {/* Team Management */}
        <MagicBentoPanel bodyClassName="space-y-4 p-6" radius={12}>
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 font-sans text-[17px] font-semibold text-[var(--text)]">
              <Users className="h-4 w-4 text-[var(--accent)]" />
              Team &amp; Permissions
            </h2>
            <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 font-mono text-[11px] uppercase text-[var(--accent)]">
              Your role: {currentUserRole}
            </span>
          </div>

          <form onSubmit={handleInviteMember} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="h-[40px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="h-[40px] rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[13px]"
            >
              <option value="recruiter">Recruiter</option>
              <option value="reviewer">Reviewer</option>
              <option value="owner">Owner</option>
            </select>
            <button type="submit" className="r1-btn-primary h-[40px] px-4 text-[13px]">
              Invite
            </button>
          </form>

          <div className="space-y-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-1.5">
            {members.map((m) => (
              <SwipeRow
                key={m.id}
                height={58}
                radius={8}
                rowColor="var(--surface)"
                drawerColor="var(--surface-subtle)"
                actionColor="var(--status-red-text)"
                label={m.full_name || m.email}
                actions={
                  m.org_role !== 'owner'
                    ? [
                        {
                          id: 'remove',
                          label: 'Remove',
                          icon: <HugeiconsIcon icon={UserRemove01Icon} size={18} strokeWidth={2} />,
                        },
                      ]
                    : []
                }
                onCommit={() => handleRemoveTeam(m.id, true)}
                className="rounded-[8px] border border-[var(--border)]"
              >
                <div className="flex w-full min-w-0 items-center justify-between gap-2 text-[13px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{m.full_name || m.email}</p>
                    <p className="truncate font-mono text-[11px] text-[var(--muted)]">{m.email}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[11px] uppercase text-[var(--muted)]">
                      {m.org_role}
                    </span>
                    {m.org_role !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTeam(m.id)}
                        aria-label={`Remove ${m.email}`}
                        className="text-[var(--muted)] hover:text-[var(--status-red-text)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </SwipeRow>
            ))}
            {invites.map((inv) => (
              <SwipeRow
                key={inv.id}
                height={52}
                radius={8}
                rowColor="var(--surface)"
                drawerColor="var(--surface-subtle)"
                actionColor="var(--status-red-text)"
                label={inv.email}
                actions={[
                  {
                    id: 'revoke',
                    label: 'Revoke',
                    icon: <HugeiconsIcon icon={Delete02Icon} size={18} strokeWidth={2} />,
                  },
                ]}
                onCommit={() => handleRemoveTeam(inv.id, true)}
                className="rounded-[8px] border border-[var(--border)]"
              >
                <div className="flex w-full min-w-0 items-center justify-between gap-2 text-[13px]">
                  <span className="truncate font-mono text-[12px] text-[var(--muted)]">
                    Pending: {inv.email} ({inv.org_role})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTeam(inv.id)}
                    className="shrink-0 text-[var(--muted)] hover:text-[var(--status-red-text)]"
                    aria-label={`Cancel invite ${inv.email}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </SwipeRow>
            ))}
          </div>

          <form onSubmit={handleAcceptInvite} className="flex gap-2 border-t border-[var(--border)] pt-3">
            <input
              type="text"
              value={acceptToken}
              onChange={(e) => setAcceptToken(e.target.value)}
              placeholder="Paste team invite token (inv_...)"
              className="h-[36px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[12px]"
            />
            <button type="submit" className="r1-btn-secondary h-[36px] px-3 text-[12px]">
              Accept invite
            </button>
          </form>
        </MagicBentoPanel>

        {/* Outbound Webhooks + Delivery Logs */}
        <MagicBentoPanel bodyClassName="space-y-4 p-6" radius={12}>
          <h2 className="inline-flex items-center gap-2 font-sans text-[17px] font-semibold text-[var(--text)]">
            <Webhook className="h-4 w-4 text-[var(--accent)]" />
            ATS &amp; Event Webhooks
          </h2>

          <form onSubmit={handleCreateWebhook} className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={whName}
                onChange={(e) => setWhName(e.target.value)}
                placeholder="Label"
                className="h-[40px] rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] sm:w-36"
              />
              <input
                type="url"
                required
                value={whUrl}
                onChange={(e) => setWhUrl(e.target.value)}
                placeholder="https://hooks.ats.com/roundone"
                className="h-[40px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[13px]"
              />
              <button type="submit" className="r1-btn-primary h-[40px] px-4 text-[13px]">
                Add
              </button>
            </div>
          </form>

          <div className="space-y-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-1.5">
            {webhooks.length === 0 ? (
              <p className="p-3 text-[13px] text-[var(--muted)]">No webhooks registered.</p>
            ) : (
              webhooks.map((w) => (
                <SwipeRow
                  key={w.id}
                  height={60}
                  radius={8}
                  rowColor="var(--surface)"
                  drawerColor="var(--surface-subtle)"
                  actionColor="var(--status-red-text)"
                  label={w.name || w.url}
                  actions={[
                    {
                      id: 'delete',
                      label: 'Delete',
                      icon: <HugeiconsIcon icon={Delete02Icon} size={18} strokeWidth={2} />,
                    },
                    {
                      id: 'test',
                      label: 'Test',
                      color: 'var(--accent)',
                      icon: <HugeiconsIcon icon={SentIcon} size={18} strokeWidth={2} />,
                      onSelect: () => handleTestWebhook(w.id),
                    },
                  ]}
                  onCommit={() => handleDeleteWebhook(w.id)}
                  className="rounded-[8px] border border-[var(--border)]"
                >
                  <div className="flex w-full min-w-0 items-center justify-between gap-2 text-[13px]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{w.name}</p>
                      <p className="truncate font-mono text-[11px] text-[var(--muted)]">{w.url}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestWebhook(w.id)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px]"
                      >
                        <Send className="h-3 w-3" /> Test
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWebhook(w.id)}
                        className="text-[var(--muted)] hover:text-[var(--status-red-text)]"
                        aria-label={`Delete webhook ${w.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </SwipeRow>
              ))
            )}
          </div>

          {/* Delivery Logs */}
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3">
            <p className="font-mono text-[10px] uppercase text-[var(--muted)]">
              Recent Webhook Deliveries
            </p>
            {deliveries.length === 0 ? (
              <p className="mt-1.5 font-mono text-[11px] text-[var(--muted)]">
                No deliveries triggered yet.
              </p>
            ) : (
              <div className="mt-1.5 max-h-[120px] space-y-1 overflow-y-auto font-mono text-[11px]">
                {deliveries.slice(0, 8).map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2">
                    <span>
                      <strong>{d.event}</strong> · HTTP {d.status_code ?? 0}
                    </span>
                    <span
                      style={{
                        color: d.success ? 'var(--status-green-text)' : 'var(--status-red-text)',
                      }}
                    >
                      {d.success ? 'OK' : 'FAIL'} ({d.duration_ms || 0}ms)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MagicBentoPanel>

        {/* Custom Coding & SQL Problem Builder (Span 2 columns) */}
        <MagicBentoPanel className="lg:col-span-2" bodyClassName="space-y-4 p-6" radius={12}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-2 font-sans text-[17px] font-semibold text-[var(--text)]">
                <Code2 className="h-4 w-4 text-[var(--accent)]" />
                Organization Custom Coding &amp; SQL Problem Builder
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                Author private coding &amp; SQL benchmarks with public/hidden test cases usable in any
                role blueprint.
              </p>
            </div>
            <span className="font-mono text-[11px] text-[var(--muted)]">
              {customProblems.length} custom problem(s)
            </span>
          </div>

          <form onSubmit={handleCreateCustomProblem} className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-5">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Problem Title
              </label>
              <input
                type="text"
                required
                value={cpTitle}
                onChange={(e) => setCpTitle(e.target.value)}
                placeholder="Rate Limiter Token Bucket"
                className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Difficulty
              </label>
              <select
                value={cpDifficulty}
                onChange={(e) => setCpDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')}
                className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                JS Fn Name
              </label>
              <input
                type="text"
                value={cpFnJs}
                onChange={(e) => setCpFnJs(e.target.value)}
                className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[12px]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Py Fn Name
              </label>
              <input
                type="text"
                value={cpFnPy}
                onChange={(e) => setCpFnPy(e.target.value)}
                className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[12px]"
              />
            </div>

            <div className="md:col-span-12">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Problem Prompt / Statement
              </label>
              <textarea
                rows={2}
                required
                value={cpDesc}
                onChange={(e) => setCpDesc(e.target.value)}
                placeholder="Given an array of integers nums and integer k, return..."
                className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[13px]"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Starter JS
              </label>
              <textarea
                rows={3}
                value={cpStarterJs}
                onChange={(e) => setCpStarterJs(e.target.value)}
                className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px]"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Starter Python
              </label>
              <textarea
                rows={3}
                value={cpStarterPy}
                onChange={(e) => setCpStarterPy(e.target.value)}
                className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px]"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Starter SQL
              </label>
              <textarea
                rows={3}
                value={cpStarterSql}
                onChange={(e) => setCpStarterSql(e.target.value)}
                className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px]"
              />
            </div>

            <div className="md:col-span-9">
              <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
                Test Cases JSON
              </label>
              <textarea
                rows={2}
                value={cpTestCases}
                onChange={(e) => setCpTestCases(e.target.value)}
                className="mt-1 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px]"
              />
            </div>
            <div className="flex items-end md:col-span-3">
              <button type="submit" disabled={busy} className="r1-btn-primary h-[42px] w-full text-[13px]">
                Save Custom Problem
              </button>
            </div>
          </form>

          {customProblems.length > 0 && (
            <div className="space-y-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-1.5">
              {customProblems.map((p) => (
                <SwipeRow
                  key={p.id}
                  height={66}
                  radius={8}
                  rowColor="var(--surface)"
                  drawerColor="var(--surface-subtle)"
                  actionColor="var(--status-red-text)"
                  label={p.title}
                  actions={[
                    {
                      id: 'delete',
                      label: 'Delete',
                      icon: <HugeiconsIcon icon={Delete02Icon} size={18} strokeWidth={2} />,
                    },
                  ]}
                  onCommit={() => handleDeleteProblem(p.id, true)}
                  className="rounded-[8px] border border-[var(--border)]"
                >
                  <div className="flex w-full min-w-0 items-center justify-between gap-3 text-[13px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <strong className="truncate">{p.title}</strong>
                        <span className="shrink-0 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[10px]">
                          {p.difficulty}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--muted)]">
                        ID: {p.id} · {(p.test_cases || []).length} test case(s) · JS:{' '}
                        {p.function_name_js || 'solve'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteProblem(p.id)}
                      aria-label={`Delete problem ${p.title}`}
                      className="shrink-0 rounded border border-[var(--border)] bg-[var(--bg)] p-1.5 text-[var(--muted)] hover:text-[var(--status-red-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </SwipeRow>
              ))}
            </div>
          )}
        </MagicBentoPanel>
      </div>
    </RecruiterShell>
  );
}
