import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Building2, Check, Wallet } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useAuth } from '@/contexts/AuthContext';
import { apiFetch } from '@/lib/api';
import { priceInRupees } from '@/lib/money';
import { workspaceDestination } from '@/lib/recruiterSetup';
import { useDocumentHead } from '@/lib/seo';
import type { SubscriptionPlan } from '@/data/roleCatalog';

const fields = [
  ['companySize', 'How many people work at your company?'],
  ['industry', 'What does your company do?'],
  ['country', 'Where is your company based?'],
  ['discoverySource', 'How did you hear about RoundOne?'],
] as const;

type Field = typeof fields[number][0];
interface SetupOptions {
  choices: Record<Field, string[]>;
  plans: SubscriptionPlan[];
  usdToInrRate: number;
}

const control = 'mt-2 block min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]';

export function RecruiterSetupPage() {
  useDocumentHead({ title: 'Set up your hiring workspace — RoundOne AI', description: 'Choose your company details and interview plan.' });
  const { org, user, refreshMe } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState(1);
  const [options, setOptions] = useState<SetupOptions | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const suggested = org?.name || 'My hiring workspace';
  const [company, setCompany] = useState(suggested);
  const [customName, setCustomName] = useState('');
  const [answers, setAnswers] = useState<Record<Field, string>>({
    companySize: org?.company_size || '', industry: org?.industry || '',
    country: org?.country || '', discoverySource: org?.discovery_source || '',
  });
  const [planId, setPlanId] = useState('current');

  useEffect(() => {
    let active = true;
    setError('');
    apiFetch<SetupOptions>('/auth/recruiter-setup', { signal: AbortSignal.timeout(15000) })
      .then(result => {
        if (!active) return;
        setOptions(result);
        setAnswers(previous => {
          const next = { ...previous };
          for (const [field] of fields) {
            if (!result.choices[field].includes(next[field])) next[field] = '';
          }
          return next;
        });
      })
      .catch(() => { if (active) setError('Unable to load workspace options. Please try again.'); });
    return () => { active = false; };
  }, [attempt]);

  const current = org?.plan || 'free_trial';
  const currentPlan = options?.plans.find(p => p.id === current);
  const currentLabel = currentPlan
    ? `${currentPlan.label} · ${priceInRupees(currentPlan.priceUsd, options?.usdToInrRate)} for ${currentPlan.months} ${currentPlan.months === 1 ? 'month' : 'months'}`
    : current === 'free_trial' ? 'Free trial · ₹0' : current.replace(/_/g, ' ');
  const domain = user?.email.split('@')[1]?.split('.')[0];
  const companyChoices = [suggested];
  if (domain && !['gmail', 'yahoo', 'hotmail', 'outlook', 'icloud', 'protonmail', 'live', 'users'].includes(domain)) {
    const name = domain[0].toUpperCase() + domain.slice(1);
    if (name !== suggested) companyChoices.push(name);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step === 1) { setStep(2); return; }
    setBusy(true);
    setError('');
    try {
      await apiFetch('/auth/recruiter-setup', { method: 'POST', signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ ...answers, companyName: company === '__custom__' ? customName.trim() : company }) });
      await refreshMe();
      navigate(planId === 'current' ? workspaceDestination(params.get('next')) :
        `/app/billing?plan=${encodeURIComponent(planId)}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your workspace details.');
    } finally {
      setBusy(false);
    }
  }

  const plans = options?.plans.filter(p => p.id !== current) || [];
  return (
    <PageShell hideFooter>
      <section className="r1-container mx-auto max-w-3xl py-10 sm:py-16">
        <div className="mb-4 flex items-center gap-3 text-sm text-[var(--muted)]">
          {step === 1 ? <Building2 aria-hidden size={18} /> : <Wallet aria-hidden size={18} />}
          <span>Workspace setup · {step} of 2</span>
        </div>
        <h1 className="font-display text-3xl leading-tight sm:text-4xl">{step === 1 ? 'Set up your company' : 'Choose your interview plan'}</h1>
        <MagicBentoPanel className="mt-6" bodyClassName="p-5 sm:p-8">
          {error && <p role="alert" className="mb-4 text-sm text-[var(--status-red-text)]">{error}</p>}
          {!options ? (error ? <button className="r1-btn-secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button> :
            <p role="status">Loading setup options…</p>) :
          <form onSubmit={submit}>
            {step === 1 ? <div className="grid gap-5 sm:grid-cols-2">
              <label className="text-sm font-semibold sm:col-span-2">Company or workspace name
                <select className={control} value={company} onChange={e => setCompany(e.target.value)}>
                  {companyChoices.map(name => <option key={name}>{name}</option>)}
                  <option value="__custom__">Use a different company name</option>
                </select>
              </label>
              {company === '__custom__' && <label className="text-sm font-semibold sm:col-span-2">Your company name
                <input className={control} autoComplete="organization" required maxLength={128} pattern=".*\S.*"
                  value={customName} onChange={e => setCustomName(e.target.value)} />
              </label>}
              {fields.map(([field, label]) => <label key={field} className="text-sm font-semibold">{label}
                <select className={control} required value={answers[field]} onChange={e => setAnswers({ ...answers, [field]: e.target.value })}>
                  <option value="">Choose an option</option>
                  {options.choices[field].map(choice => <option key={choice}>{choice}</option>)}
                </select>
              </label>)}
            </div> : <fieldset className="grid gap-3">
              <legend className="sr-only">Workspace plan</legend>
              {[{ id: 'current', label: 'Keep my current plan', description: currentLabel }, ...plans.map(p => ({
                id: p.id, label: p.label, description: `${priceInRupees(p.priceUsd, options.usdToInrRate)} for ${p.months} ${p.months === 1 ? 'month' : 'months'} · ${p.includedInterviews} interviews`,
              }))].map(p => <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-xl border p-4"
                style={{ borderColor: planId === p.id ? 'var(--accent)' : 'var(--border)' }}>
                <input type="radio" name="plan" value={p.id} checked={planId === p.id} onChange={() => setPlanId(p.id)} />
                <span><strong className="block text-base">{p.label}</strong><span className="text-sm text-[var(--muted)]">{p.description}</span></span>
              </label>)}
            </fieldset>}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              {step === 2 && <button type="button" className="r1-btn-secondary" disabled={busy} onClick={() => { setError(''); setStep(1); }}>Back</button>}
              <button className="r1-btn-primary" disabled={busy}>
                {busy ? 'Saving…' : step === 1 ? 'Choose plan' : planId === 'current' ? 'Open workspace' : 'Review checkout'}
                {step === 2 && planId === 'current' ? <Check size={16} /> : <ArrowRight size={16} />}
              </button>
            </div>
          </form>}
        </MagicBentoPanel>
      </section>
    </PageShell>
  );
}
