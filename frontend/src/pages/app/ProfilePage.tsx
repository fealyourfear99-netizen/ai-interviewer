import { RecruiterSetupPage } from './RecruiterSetupPage';
import { formatInr } from '@/lib/money';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, ContactRound, Wallet } from 'lucide-react';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useAuth } from '@/contexts/AuthContext';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

interface Order {
  id: string;
  type: string;
  amount_inr?: number | null;
  amount_usd: number;
  status: string;
  created_at?: string;
}

interface Balance {
  creditsRemaining: number;
  creditsUsed?: number;
  plan: string;
  subscriptionPlan?: { label?: string } | null;
  stripeSubscriptionStatus?: string | null;
  subscriptionExpiresAt?: string | null;
  recentOrders?: Order[];
}

function readable(value?: string | null) {
  const text = value?.trim().replace(/_/g, ' ');
  return text && text.charAt(0).toUpperCase() + text.slice(1);
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const priceFormat = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });

function showDate(value?: string | null) {
  if (!value) return undefined;
  // SQLite's CURRENT_TIMESTAMP dates are UTC and have no zone suffix.
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(' ', 'T') + 'Z' : value;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : undefined;
}

function Details({ rows }: { rows: [string, string | null | undefined][] }) {
  return (
    <dl className="r1-account-details">
      {rows.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value || 'Not provided'}</dd></div>
      ))}
    </dl>
  );
}

function PersonalLocation({ userId }: { userId: string }) {
  const key = `roundone_profile_location:${userId}`;
  const [place, setPlace] = useState(() => {
    try { return localStorage.getItem(key) || ''; } catch { return ''; }
  });
  const [message, setMessage] = useState('');

  function save(event: FormEvent) {
    event.preventDefault();
    try {
      const location = place.trim();
      localStorage.setItem(key, location);
      setPlace(location);
      setMessage('Saved on this device.');
    } catch {
      setMessage('Unable to save in this browser.');
    }
  }

  return (
    <form className="r1-place-form" onSubmit={save}>
      <label htmlFor="profile-location">Personal location <small>On this device</small></label>
      <div>
        <input id="profile-location" value={place} maxLength={120} placeholder="City or region"
          onChange={event => { setPlace(event.target.value); setMessage(''); }} />
        <button className="r1-btn-secondary" type="submit">Save</button>
      </div>
      <span role="status">{message}</span>
    </form>
  );
}

function WorkspaceBilling({ orgId }: { orgId?: string }) {
  const [billing, setBilling] = useState<Balance | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setBilling(null);
    setError(false);
    apiFetch<Balance>('/billing/balance', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setBilling(data); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [orgId, attempt]);

  return (
    <MagicBentoPanel as="section" bodyClassName="r1-account-panel">
      <h2><Wallet aria-hidden="true" />Plan and billing</h2>
      {error && <div role="alert" className="r1-account-feedback">
        Billing details could not be loaded.
        <button className="r1-btn-secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button>
      </div>}
      {!error && !billing && <p role="status">Loading billing details…</p>}
      {billing && <>
        <dl className="r1-credit-summary">
          <div><dt>Available credits</dt><dd>{billing.creditsRemaining?.toLocaleString() ?? '—'}</dd></div>
          <div><dt>Used for completed interviews</dt><dd>{billing.creditsUsed?.toLocaleString() ?? '—'}</dd></div>
        </dl>
        <Details rows={[
          ['Workspace plan', billing.subscriptionPlan?.label || readable(billing.plan)],
          ['Subscription status', readable(billing.stripeSubscriptionStatus) || 'No status recorded'],
          ['Subscription expiry', showDate(billing.subscriptionExpiresAt) || 'No expiry recorded'],
        ]} />
        {billing.recentOrders && <section className="r1-profile-orders">
          <h3>Recent orders</h3>
          {billing.recentOrders.length ? <ul>
            {billing.recentOrders.slice(0, 3).map(order => (
              <li key={order.id}>
                <div><strong>{order.type === 'pay_per_use' ? 'Interview credits' : readable(order.type)}</strong>
                  <small>{showDate(order.created_at) || 'Date unavailable'}</small></div>
                <div><strong>{order.amount_inr != null ? formatInr(order.amount_inr) : priceFormat.format(order.amount_usd)}</strong><small>{readable(order.status)}</small></div>
              </li>
            ))}
          </ul> : <p>No orders yet.</p>}
        </section>}
      </>}
      <Link to="/app/billing" className="r1-btn-secondary">Billing and invoices <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </MagicBentoPanel>
  );
}

export function ProfilePage() {
  useDocumentHead({ title: 'Recruiter profile — FlexHire', description: 'Your contact details, organization, and workspace billing.' });
  const { user, org } = useAuth();
  const [editingCompany, setEditingCompany] = useState(false);
  const name = (user?.full_name || user?.fullName || '').trim();
  const initials = name.split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('') || user?.email?.charAt(0);
  const role = readable(user?.org_role || user?.role);
  const job = user?.job_title || user?.jobTitle;

  return (
    <RecruiterShell title="Recruiter profile">
      <div className="r1-account-identity">
        <span className="r1-account-avatar" aria-hidden="true">{initials?.toUpperCase() || '?'}</span>
        <div><h2>{name || user?.email || 'Recruiter'}</h2>
          <p>{[job, org?.name].filter(Boolean).join(' · ')}</p></div>
        {role && <span className="r1-account-role">{role}</span>}
      </div>
      <div className="r1-account-grid">
        <div className="r1-account-sections">
          <MagicBentoPanel as="section" bodyClassName="r1-account-panel">
            <h2><ContactRound aria-hidden="true" />Personal details</h2>
            <Details rows={[
              ['Email address', user?.email], ['Phone number', user?.phone], ['Job title', job],
              ['Email verification', user?.is_verified == null ? undefined : user.is_verified ? 'Verified' : 'Unverified'],
              ['Account status', readable(user?.approval_status)],
            ]} />
            {user?.id && <PersonalLocation key={user.id} userId={user.id} />}
          </MagicBentoPanel>
          <MagicBentoPanel as="section" bodyClassName="r1-account-panel">
            <h2><Building2 aria-hidden="true" />Organization</h2>
            <Details rows={[
              ['Company name', org?.name], ['Industry', org?.industry], ['Company size', org?.company_size],
              ['Country', org?.country], ['How you heard about FlexHire', org?.discovery_source], ['Website', org?.website], ['Workspace role', role],
            ]} />
            {org && ['owner', 'admin'].includes(user?.org_role || user?.role || '') &&
              <button className="r1-btn-secondary" onClick={() => setEditingCompany(true)}>Edit company details</button>}
          </MagicBentoPanel>
          {editingCompany && <RecruiterSetupPage key={org?.id} editCompany onDismiss={() => setEditingCompany(false)} />}
        </div>
        <WorkspaceBilling key={org?.id} orgId={org?.id} />
      </div>
    </RecruiterShell>
  );
}
