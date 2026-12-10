import { priceInRupees, formatInr } from '@/lib/money';
import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  Gift,
  Minus,
  Plus,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { CheckoutModal } from '@/components/app/CheckoutModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import PixelCard from '@/components/reactbits/PixelCard';
import {
  DEFAULT_DURATION_TIERS,
  DEFAULT_SUBSCRIPTION_PLANS,
  type DurationTier,
  type SubscriptionPlan,
} from '@/data/roleCatalog';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

interface BillingOrder {
  id: string;
  type: string;
  plan_id?: string | null;
  quantity?: number | null;
  duration_minutes?: number | null;
  amount_inr?: number | null;
  amount_usd: number;
  status: string;
  payment_method?: string;
  coupon_code?: string | null;
  utr_number?: string;
  stripe_invoice_id?: string | null;
  invoice_pdf_url?: string | null;
  hosted_invoice_url?: string | null;
  created_at?: string;
}

interface BillingEvent {
  id: string;
  order_id?: string;
  amount_inr?: number | null;
  event: string;
  amount_usd?: number;
  created_at?: string;
}

interface BillingMethods {
  stripeConfigured: boolean;
  razorpayConfigured?: boolean;
  upiDirectConfigured: boolean;
  upiId?: string | null;
  upiName?: string;
  usdToInrRate: number;
  bankTransferConfigured?: boolean;
  bankDetails?: {
    holder?: string;
    bankName?: string;
    accountNumber?: string;
    ifscOrSwift?: string;
  } | null;
  enabledMethods: {
    card: boolean;
    upiDirect: boolean;
    bankTransfer: boolean;
    razorpay: boolean;
  };
}

interface UsageTelemetry {
  totalJobs: number;
  completedInterviews: number;
  stats?: {
    total_interviews?: number;
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_est_cost_inr?: number;
  };
}

const QTY_PRESETS = [
  { qty: 1, label: '1 Interview' },
  { qty: 5, label: '5 Interviews' },
  { qty: 10, label: '10 (+1 FREE)' },
  { qty: 20, label: '20 (+2 FREE)' },
  { qty: 50, label: '50 (+5 FREE)' },
  { qty: 100, label: '100 (+10 FREE)' },
] as const;

export function BillingPage() {
  useDocumentHead({
    title: 'Usage & Billing — RoundOne AI Workspace',
    description:
      'View remaining interview credits, compare plans, and find your workspace orders.',
  });

  const [params] = useSearchParams();
  const requestedPlanId = params.get('plan');
  const [tab, setTab] = useState<'ppu' | 'sub' | 'history'>(requestedPlanId ? 'sub' : 'ppu');
  const [credits, setCredits] = useState(0);
  const [plan, setPlan] = useState('free_trial');
  const [expiryAt, setExpiryAt] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageTelemetry | null>(null);

  const [durationTiers, setDurationTiers] = useState<DurationTier[]>(DEFAULT_DURATION_TIERS);
  const [subPlans, setSubPlans] = useState<SubscriptionPlan[]>(DEFAULT_SUBSCRIPTION_PLANS);
  const [selectedMinutes, setSelectedMinutes] = useState(() => Number(params.get('minutes')) || 10);
  const [quantity, setQuantity] = useState(() => Math.min(9999, Math.max(1, Math.floor(Number(params.get('quantity'))) || 10)));
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);

  const [orders, setOrders] = useState<BillingOrder[]>([]);
  const [events, setEvents] = useState<BillingEvent[]>([]);
  const [methods, setMethods] = useState<BillingMethods | null>(null);
  const [loading, setLoading] = useState(true);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState<'pay_per_use' | 'subscription'>('pay_per_use');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadBilling = (openRequestedPlan = false) => {
    setLoading(true);
    Promise.all([
      apiFetch<{
        creditsRemaining: number;
        plan: string;
        subscriptionExpiresAt?: string | null;
        recentOrders?: BillingOrder[];
      }>('/billing/balance').catch(() => null),
      apiFetch<UsageTelemetry>('/usage').catch(() => null),
      apiFetch<{ durationTiers?: DurationTier[]; subscriptionPlans?: SubscriptionPlan[] }>(
        '/billing/pricing',
        { skipAuth: true },
      ).catch(() => null),
      apiFetch<BillingMethods>('/billing/methods', { skipAuth: true }).catch(() => null),
      apiFetch<{ orders: BillingOrder[]; events?: BillingEvent[] }>('/billing/history').catch(
        () => null,
      ),
    ])
      .then(([bal, usg, pricing, meth, hist]) => {
        if (bal) {
          setCredits(bal.creditsRemaining ?? 0);
          setPlan(bal.plan || 'free_trial');
          setExpiryAt(bal.subscriptionExpiresAt || null);
        }
        if (usg) setUsage(usg);
        if (pricing?.durationTiers && pricing.durationTiers.length > 0) {
          setDurationTiers(pricing.durationTiers);
        }
        if (pricing?.subscriptionPlans && pricing.subscriptionPlans.length > 0) {
          setSubPlans(pricing.subscriptionPlans);
        }
        if (meth) setMethods(meth);
        const requestedPlan = pricing?.subscriptionPlans?.find(p => p.id === requestedPlanId);
        if (openRequestedPlan && requestedPlanId && requestedPlan && meth?.usdToInrRate) {
          setSelectedPlan(requestedPlan);
          setCheckoutMode('subscription');
          setCheckoutOpen(true);
        } else if (openRequestedPlan && requestedPlanId) {
          setErrorMsg('That checkout is unavailable. Review the available subscriptions below.');
        }
        setOrders(hist?.orders || bal?.recentOrders || []);
        setEvents(hist?.events || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBilling(true);
  }, [requestedPlanId]);

  const activeTier =
    durationTiers.find((t) => t.minutes === selectedMinutes) ||
    durationTiers[0] ||
    DEFAULT_DURATION_TIERS[0];
  const freeBonus = Math.floor(quantity / 10);
  const billedFor = Math.max(1, quantity - freeBonus);
  const baseUsd = +(quantity * activeTier.priceUsd).toFixed(2);
  const totalUsd = +(billedFor * activeTier.priceUsd).toFixed(2);
  const inr = (usd: number) => priceInRupees(usd, methods?.usdToInrRate);
  const effectivePerInterview = totalUsd / Math.max(1, quantity);

  const openPortal = async () => {
    setErrorMsg('');
    try {
      const res = await apiFetch<{ url: string }>('/billing/portal', { method: 'POST' });
      if (res.url) window.open(res.url, '_blank', 'noreferrer');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stripe billing portal unavailable.');
    }
  };

  const handleFetchInvoice = async (orderId: string) => {
    setErrorMsg('');
    try {
      const res = await apiFetch<{ invoicePdfUrl?: string; hostedInvoiceUrl?: string }>(
        `/billing/orders/${encodeURIComponent(orderId)}/invoice`,
      );
      const url = res.invoicePdfUrl || res.hostedInvoiceUrl;
      if (url) window.open(url, '_blank', 'noreferrer');
      else setErrorMsg('No PDF invoice available yet for this order.');
      loadBilling();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch invoice.');
    }
  };

  const totalTokens =
    (usage?.stats?.total_input_tokens || 0) + (usage?.stats?.total_output_tokens || 0);

  return (
    <RecruiterShell
      title="Usage and billing"
      actions={
        methods?.stripeConfigured ? (
          <button type="button" onClick={openPortal} className="r1-btn-secondary h-[38px] text-[13px]">
            <ExternalLink className="h-4 w-4" />
            Stripe portal
          </button>
        ) : undefined
      }
    >
      {errorMsg && (
        <div
          className="mb-5 rounded-[8px] border px-4 py-3 text-[14px]"
          style={{
            borderColor: 'var(--status-red-text)',
            backgroundColor: 'var(--status-red-bg)',
            color: 'var(--status-red-text)',
          }}
        >
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div
          className="mb-5 rounded-[8px] border px-4 py-3 text-[14px]"
          style={{
            borderColor: 'var(--status-green-text)',
            backgroundColor: 'var(--status-green-bg)',
            color: 'var(--status-green-text)',
          }}
        >
          {statusMsg}
        </div>
      )}

      {/* Wallet & Usage Strip */}
      <MagicBento
        columns={4}
        minCellWidth={190}
        rowHeight={152}
        autoHeight
        interactive
        enableTilt
        intro={false}
        textAutoHide={false}
        gap={14}
        radius={14}
        items={[
          {
            id: 'bill-credits',
            title: 'Remaining Credits',
            content: (
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                  <span>Remaining Credits</span>
                  <CreditCard className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 font-display text-[40px] leading-none text-[var(--text)] tabular-nums">
                  {loading ? '—' : credits.toLocaleString()}
                </p>
                <p className="mt-2 font-mono text-[11px] text-[var(--muted)]">
                  Credits never expire on pay-as-you-go
                </p>
              </div>
            ),
          },
          {
            id: 'bill-plan',
            title: 'Active Plan',
            content: (
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                  <span>Active Plan</span>
                  <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 font-display text-[28px] leading-tight text-[var(--text)] capitalize">
                  {plan.replace(/_/g, ' ')}
                </p>
                <p className="mt-2 font-mono text-[11px] text-[var(--muted)]">
                  {expiryAt
                    ? `Renews / Expires ${new Date(expiryAt).toLocaleDateString()}`
                    : 'Pay-per-interview enabled'}
                </p>
              </div>
            ),
          },
          {
            id: 'bill-calls',
            title: 'Completed interviews',
            content: (
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                  <span>Completed interviews</span>
                  <Activity className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 font-display text-[40px] leading-none text-[var(--text)] tabular-nums">
                  {usage?.stats?.total_interviews ?? usage?.completedInterviews ?? 0}
                </p>
                <p className="mt-2 font-mono text-[11px] text-[var(--muted)]">
                  Across {usage?.totalJobs ?? 0} configured role(s)
                </p>
              </div>
            ),
          },
          {
            id: 'bill-usage',
            title: 'Estimated AI usage',
            content: (
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                  <span>Estimated AI usage</span>
                  <Receipt className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 font-display text-[40px] leading-none text-[var(--text)] tabular-nums">
                  ₹{(usage?.stats?.total_est_cost_inr || 0).toFixed(2)}
                </p>
                <p className="mt-2 font-mono text-[11px] text-[var(--muted)]">
                  {totalTokens.toLocaleString()} tokens processed
                </p>
              </div>
            ),
          },
        ]}
      />

      {/* Inner Tabs */}
      <div className="mt-6 border-b border-[var(--border)] pb-3">
        <PillNav
          tabs
          layout="joined"
          size="sm"
          surface="solid"
          itemStyle="text"
          hoverEffect="glide"
          indicator="pill"
          accent
          intro={false}
          collapse="auto"
          ariaLabel="Billing sections"
          activeValue={tab}
          items={[
            { value: 'ppu', label: 'Interview credits' },
            { value: 'sub', label: 'Subscriptions' },
            { value: 'history', label: `Orders & Invoices (${orders.length})` },
          ]}
          onValueChange={(nextTab) => setTab(nextTab as typeof tab)}
        />
      </div>

      {/* TAB 1: PAY PER INTERVIEW */}
      {tab === 'ppu' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Duration Tier Cards */}
            <MagicBentoPanel bodyClassName="p-5" radius={12}>
              <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
                1. Choose interview length
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {durationTiers.map((tier) => {
                  const selected = tier.minutes === selectedMinutes;
                  return (
                    <button
                      key={tier.minutes}
                      type="button"
                      onClick={() => setSelectedMinutes(tier.minutes)}
                      className="rounded-[10px] border p-3.5 text-left transition-colors"
                      style={{
                        backgroundColor: selected ? 'var(--accent-tint)' : 'var(--bg)',
                        borderColor: selected ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <strong className="text-[15px]">{tier.label}</strong>
                        <span
                          className="font-mono text-[15px] font-bold"
                          style={{ color: selected ? 'var(--accent)' : 'var(--text)' }}
                        >
                          {inr(tier.priceUsd)}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] text-[var(--muted)]">{tier.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </MagicBentoPanel>

            {/* Step 2: Quantity & Bonus Presets */}
            <MagicBentoPanel bodyClassName="p-5" radius={12}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
                  2. Choose how many interviews
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.min(9999, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
                    aria-label="Interview quantity"
                    className="h-[34px] w-20 rounded border border-[var(--border)] bg-[var(--bg)] text-center font-mono text-[14px]"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(9999, q + 1))}
                    aria-label="Increase quantity"
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {QTY_PRESETS.map((p) => (
                  <button
                    key={p.qty}
                    type="button"
                    onClick={() => setQuantity(p.qty)}
                    className="rounded-[8px] border px-3 py-1.5 font-mono text-[12px]"
                    style={{
                      backgroundColor: quantity === p.qty ? 'var(--accent)' : 'var(--bg)',
                      borderColor: quantity === p.qty ? 'var(--accent)' : 'var(--border)',
                      color: quantity === p.qty ? '#ffffff' : 'var(--text)',
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </MagicBentoPanel>

            {/* Pricing Reference Table */}
            <MagicBentoPanel bodyClassName="overflow-x-auto" radius={12}>
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg)] font-mono text-[11px] uppercase text-[var(--muted)]">
                    <th className="px-4 py-2.5">Duration</th>
                    <th className="px-4 py-2.5 text-right">Per Interview</th>
                    <th className="px-4 py-2.5 text-right">Hourly Eq</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {durationTiers.map((t) => (
                    <tr
                      key={t.minutes}
                      style={{
                        backgroundColor:
                          t.minutes === selectedMinutes ? 'var(--accent-tint)' : 'transparent',
                      }}
                    >
                      <td className="px-4 py-2.5 font-semibold">
                        {t.label}{' '}
                        <span className="font-normal text-[var(--muted)]">({t.subtitle})</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">
                        {inr(t.priceUsd)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--muted)]">
                        {inr((t.priceUsd * (60 / t.minutes)))}/hr
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MagicBentoPanel>
          </div>

          {/* Right: Live Quote Card */}
          <div className="lg:col-span-5">
            <PixelCard
              fluid
              variant="vermilion"
              trigger="always"
              origin="pointer"
              pixelSize={2.4}
              gap={7}
              speed={26}
              opacity={0.34}
              fade={0.86}
              spotlight={0.65}
              glow={0.35}
              radius={14}
              noFocus
              className="p-6"
            >
              <h2 className="font-display text-[26px] leading-none text-[var(--text)]">
                Order summary
              </h2>
              <div className="mt-4 space-y-2.5 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Duration</span>
                  <span className="font-mono font-semibold">{activeTier.label}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Unit rate</span>
                  <span className="font-mono">{inr(activeTier.priceUsd)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Credits received</span>
                  <span className="font-mono font-semibold">{quantity} interviews</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted)]">Base value</span>
                  <span className="font-mono">{inr(baseUsd)}</span>
                </div>
                {freeBonus > 0 && (
                  <div className="flex justify-between" style={{ color: 'var(--status-green-text)' }}>
                    <span className="inline-flex items-center gap-1">
                      <Gift className="h-3.5 w-3.5" /> Free Bonus
                    </span>
                    <span className="font-mono font-semibold">
                      +{freeBonus} FREE (-{inr((freeBonus * activeTier.priceUsd))})
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[var(--border)] pt-3">
                  <span className="font-semibold">You pay for</span>
                  <span className="font-mono">{billedFor} interviews</span>
                </div>
                <div className="flex items-baseline justify-between pt-1">
                  <span className="font-semibold">Total INR</span>
                  <span className="font-display text-[36px] leading-none text-[var(--accent)] tabular-nums">
                    {inr(totalUsd)}
                  </span>
                </div>
                <p className="text-right font-mono text-[11px] text-[var(--muted)]">
                  Effective rate: {inr(effectivePerInterview)} / interview
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCheckoutMode('pay_per_use');
                  if (!methods?.usdToInrRate) { setErrorMsg('Pricing is unavailable. Reload billing to try again.'); return; }
                  setCheckoutOpen(true);
                }}
                className="mt-5 r1-btn-primary w-full"
              >
                Proceed to Checkout ({inr(totalUsd)})
              </button>
            </PixelCard>
          </div>
        </div>
      )}

      {/* TAB 2: SUBSCRIPTION PACKAGES */}
      {tab === 'sub' && (
        <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {subPlans.map((p, idx) => {
            const cpi = p.priceUsd / p.includedInterviews;
            return (
              <PixelCard
                key={p.id}
                fluid
                variant={p.popular ? 'vermilion' : 'default'}
                trigger={p.popular ? 'always' : 'hover'}
                origin="pointer"
                intro
                introDelay={idx * 80}
                pixelSize={2.2}
                gap={6}
                speed={p.popular ? 30 : 34}
                opacity={p.popular ? 0.36 : 0.42}
                fade={0.84}
                spotlight={0.6}
                glow={p.popular ? 0.36 : 0.25}
                radius={14}
                noFocus
                className="h-full justify-between p-5"
              >
                <div>
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase">
                    <span style={{ color: p.popular ? 'var(--accent)' : 'var(--muted)' }}>
                      {p.label}
                    </span>
                    {p.popular && (
                      <span
                        className="rounded px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: 'var(--accent)' }}
                      >
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="mt-2 font-display text-[38px] leading-none tabular-nums">
                    {inr(p.priceUsd)}
                    <span className="font-mono text-[12px] text-[var(--muted)]">
                      /{p.months}mo
                    </span>
                  </p>
                  <div className="mt-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5 text-center">
                    <p className="font-semibold text-[var(--text)]">
                      {p.includedInterviews.toLocaleString()} Interviews
                    </p>
                    <p className="font-mono text-[11px] text-[var(--muted)]">{inr(cpi)}/interview</p>
                  </div>
                  {p.savingsLabel && (
                    <p
                      className="mt-2 inline-block rounded px-2 py-0.5 font-mono text-[11px] font-semibold"
                      style={{
                        color: 'var(--status-green-text)',
                        backgroundColor: 'var(--status-green-bg)',
                      }}
                    >
                      {p.savingsLabel.replace(/\$(\d+(?:\.\d+)?)/g, (_, value: string) => inr(Number(value)))}
                    </p>
                  )}
                  <ul className="mt-3 space-y-1 text-[12px] text-[var(--muted)]">
                    <li>
                      <Check className="mr-1 inline h-3.5 w-3.5 text-[var(--accent)]" /> Full AI
                      Voice &amp; Rubric
                    </li>
                    <li>
                      <Check className="mr-1 inline h-3.5 w-3.5 text-[var(--accent)]" /> Server
                      Code Judge &amp; Proctor
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlan(p);
                    setCheckoutMode('subscription');
                    if (!methods?.usdToInrRate) { setErrorMsg('Pricing is unavailable. Reload billing to try again.'); return; }
                  setCheckoutOpen(true);
                  }}
                  className={`mt-5 w-full text-[13px] ${p.popular ? 'r1-btn-primary' : 'r1-btn-secondary'}`}
                >
                  Choose {p.label}
                </button>
              </PixelCard>
            );
          })}
        </div>
      )}

      {/* TAB 3: ORDER HISTORY & INVOICES */}
      {tab === 'history' && (
        <div className="mt-6 space-y-6">
          <MagicBentoPanel radius={12}>
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
              <Receipt className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
                Orders and invoices
              </h2>
            </div>

            {orders.length === 0 ? (
              <p className="p-6 text-[14px] text-[var(--muted)]">No billing orders recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--bg)] font-mono text-[11px] uppercase text-[var(--muted)]">
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Package</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status / UTR</th>
                      <th className="px-4 py-3 text-right">Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {orders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="px-4 py-3 font-mono text-[12px]">
                          <div>{ord.id.slice(0, 16)}</div>
                          {ord.payment_method && (
                            <div className="text-[10px] uppercase text-[var(--muted)]">
                              {ord.payment_method}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {ord.type === 'pay_per_use'
                            ? `${ord.quantity || 1} interviews (${ord.duration_minutes || 30}m)`
                            : (ord.plan_id || 'Subscription').replace(/_/g, ' ')}
                          {ord.coupon_code && (
                            <span className="ml-2 rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px]">
                              {ord.coupon_code}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold">
                          {ord.amount_inr != null ? formatInr(ord.amount_inr) : `$${Number(ord.amount_usd || 0).toFixed(2)} USD`}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] uppercase">
                          <div>{ord.status}</div>
                          {ord.utr_number && (
                            <div className="text-[10px] text-[var(--muted)]">
                              UTR: {ord.utr_number}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {ord.invoice_pdf_url || ord.hosted_invoice_url ? (
                            <a
                              href={ord.invoice_pdf_url || ord.hosted_invoice_url || '#'}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px] no-underline"
                            >
                              <Download className="h-3 w-3" /> PDF
                            </a>
                          ) : ord.status === 'paid' && ord.stripe_invoice_id ? (
                            <button
                              type="button"
                              onClick={() => handleFetchInvoice(ord.id)}
                              className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px]"
                            >
                              <Download className="h-3 w-3" /> Fetch
                            </button>
                          ) : (
                            <span className="font-mono text-[11px] text-[var(--muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </MagicBentoPanel>

          {events.length > 0 && (
            <MagicBentoPanel bodyClassName="p-5" radius={12}>
              <h3 className="font-mono text-[11px] uppercase text-[var(--muted)]">
                Recent payments
              </h3>
              <div className="mt-2.5 divide-y divide-[var(--border)] font-mono text-[12px]">
                {events.slice(0, 12).map((ev) => (
                  <div key={ev.id} className="flex justify-between py-2">
                    <span>{ev.event}</span>
                    <span className="text-[var(--muted)]">
                      {ev.amount_inr != null ? `${formatInr(ev.amount_inr)} · ` : ev.amount_usd != null ? `$${Number(ev.amount_usd).toFixed(2)} · ` : ''}
                      {ev.created_at ? new Date(ev.created_at).toLocaleDateString() : ''}
                    </span>
                  </div>
                ))}
              </div>
            </MagicBentoPanel>
          )}
        </div>
      )}

      <CheckoutModal
        open={checkoutOpen}
        mode={checkoutMode}
        quantity={quantity}
        tier={activeTier}
        plan={selectedPlan}
        methods={methods}
        onClose={() => setCheckoutOpen(false)}
        onCompleted={(msg) => {
          setStatusMsg(msg);
          loadBilling();
        }}
      />
    </RecruiterShell>
  );
}
