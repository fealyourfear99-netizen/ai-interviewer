import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useAuth } from '@/contexts/AuthContext';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

interface Balance {
  creditsRemaining: number;
  creditsUsed?: number;
  plan: string;
  subscriptionPlan?: { name?: string };
  stripeSubscriptionStatus?: string;
  subscriptionExpiresAt?: string;
}

function Details({ rows }: { rows: [string, string | undefined][] }) {
  return <dl className="r1-account-details">{rows.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value || 'Not provided'}</dd></div>
  ))}</dl>;
}

export function ProfilePage() {
  useDocumentHead({ title: 'My profile — RoundOne AI', description: 'Your recruiter profile and workspace billing.' });
  const { user, org } = useAuth();
  const [billing, setBilling] = useState<Balance | null>(null);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setBilling(null);
    setError(false);
    apiFetch<Balance>('/billing/balance').then(data => { if (active) setBilling(data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [org?.id, attempt]);
  const locationKey = user?.id ? `roundone_profile_location:${user.id}` : '';
  const [place, setPlace] = useState('');
  const [saved, setSaved] = useState('');
  useEffect(() => {
    try { setPlace(locationKey ? localStorage.getItem(locationKey) || '' : ''); }
    catch { setPlace(''); }
    setSaved('');
  }, [locationKey]);
  const name = user?.full_name || user?.fullName;
  return <RecruiterShell title="My profile">
    <div className="r1-account-grid">
      <MagicBentoPanel bodyClassName="r1-account-panel">
        <div className="r1-account-avatar" aria-hidden="true">{(name || user?.email || '?').slice(0,1).toUpperCase()}</div>
        <h2>{name || 'Personal details'}</h2>
        <Details rows={[
          ['Email', user?.email], ['Job title', user?.job_title || user?.jobTitle],
          ['Workspace role', user?.org_role || user?.role], ['Account status', user?.approval_status?.replace(/_/g,' ')],
          ['Organization', org?.name], ['Organization location', org?.country],
        ]} />
        <form className="r1-place-form" onSubmit={event => {
          event.preventDefault();
          if (!locationKey) return;
          try {
            localStorage.setItem(locationKey, place.trim());
            setSaved('Saved on this device.');
          } catch { setSaved('Unable to save in this browser.'); }
        }}>
          <label htmlFor="profile-location">Personal location · this device</label>
          <div><input id="profile-location" value={place} maxLength={120} placeholder="City or region"
            onChange={event => { setPlace(event.target.value); setSaved(''); }} />
            <button className="r1-btn-secondary" type="submit">Save</button></div>
          <span role="status">{saved}</span>
        </form>
      </MagicBentoPanel>
      <MagicBentoPanel bodyClassName="r1-account-panel">
        <h2>Workspace billing</h2>
        {error ? <div role="alert">Billing details could not be loaded. <button className="r1-btn-secondary" onClick={() => retry(n => n + 1)}>Retry</button></div> :
          !billing ? <p role="status">Loading billing details…</p> : <>
            <div className="r1-credit-summary"><strong>{billing.creditsRemaining}</strong> credits remaining</div>
            <Details rows={[
              ['Credits used on recorded completions', billing.creditsUsed?.toLocaleString()],
              ['Plan', (billing.subscriptionPlan?.name || billing.plan)?.replace(/_/g,' ')],
              ['Subscription status', billing.stripeSubscriptionStatus?.replace(/_/g,' ') || 'No provider status recorded'],
              ['Subscription expiry', billing.subscriptionExpiresAt ? new Date(billing.subscriptionExpiresAt).toLocaleDateString() : 'No expiry recorded'],
            ]} />
          </>}
        <Link to="/app/billing" className="r1-btn-secondary">Billing and invoices</Link>
      </MagicBentoPanel>
    </div>
  </RecruiterShell>;
}
