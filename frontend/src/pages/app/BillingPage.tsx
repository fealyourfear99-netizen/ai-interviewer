import { formatInr } from '@/lib/money';
import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  Activity,
  CreditCard,
  Download,
  ExternalLink,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { CheckoutModal } from '@/components/app/CheckoutModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import { InterviewOffers, type InterviewOffer } from '@/components/InterviewOffers';
import offers from '../../../../backend/src/billing/interviewOffers.json';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

interface WorkspacePlan { id: string; label: string; months: number; includedInterviews: number; totalInr: number }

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

export function BillingPage() {
  useDocumentHead({
    title: 'Usage & Billing — FlexHire Workspace',
    description:
      'View remaining interview credits, compare plans, and find your workspace orders.',
  });

  const [params] = useSearchParams();
  const [tab, setTab] = useState<'ppu' | 'history'>('ppu');
  const [credits, setCredits] = useState(0);
  const [plan, setPlan] = useState('free_trial');
  const [expiryAt, setExpiryAt] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageTelemetry | null>(null);

  const requested = Number(params.get('quantity'));
  const [offer, setOffer] = useState<InterviewOffer>(offers.find(item => item.quantity === requested) ?? offers[0]);

  const [orders, setOrders] = useState<BillingOrder[]>([]);
  const [events, setEvents] = useState<BillingEvent[]>([]);
  const [methods, setMethods] = useState<BillingMethods | null>(null);
  const [loading, setLoading] = useState(true);

  const [planChoice, setPlanChoice] = useState(params.get('plan') || '');
  const [plans, setPlans] = useState<WorkspacePlan[]>([]);
  const selectedPlan = plans.find(p => p.id === planChoice);
  const [checkoutOpen, setCheckoutOpen] = useState(!!planChoice || offers.some(item => item.quantity === requested));
  const requestedPlan = params.get('plan');
  useEffect(() => {
    if (requestedPlan) { setPlanChoice(requestedPlan); setCheckoutOpen(true); }
  }, [requestedPlan]);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadBilling = () => {
    setLoading(true);
    Promise.all([
      apiFetch<{subscriptionPlans: WorkspacePlan[]}>('/billing/pricing').then(r => setPlans(r.subscriptionPlans)).catch(() => setErrorMsg('Could not load subscription plans. Refresh to try again.')),
      apiFetch<{
        creditsRemaining: number;
        plan: string;
        subscriptionExpiresAt?: string | null;
        recentOrders?: BillingOrder[];
      }>('/billing/balance').catch(() => null),
      apiFetch<UsageTelemetry>('/usage').catch(() => null),
      apiFetch<BillingMethods>('/billing/methods', { skipAuth: true }).catch(() => null),
      apiFetch<{ orders: BillingOrder[]; events?: BillingEvent[] }>('/billing/history').catch(
        () => null,
      ),
    ])
      .then(([, bal, usg, meth, hist]) => {
        if (bal) {
          setCredits(bal.creditsRemaining ?? 0);
          setPlan(bal.plan || 'free_trial');
          setExpiryAt(bal.subscriptionExpiresAt || null);
        }
        if (usg) setUsage(usg);
        if (meth) setMethods(meth);
        setOrders(hist?.orders || bal?.recentOrders || []);
        setEvents(hist?.events || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBilling();
  }, []);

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
            { value: 'ppu', label: 'Packs and plans' },
            { value: 'history', label: `Orders & Invoices (${orders.length})` },
          ]}
          onValueChange={(nextTab) => setTab(nextTab as typeof tab)}
        />
      </div>

      {tab === 'ppu' && (
        <>
          <h2 className="mt-6 text-xl font-semibold">Interview packs</h2>
          <InterviewOffers onChoose={selected => { setPlanChoice(''); setOffer(selected); setCheckoutOpen(true); }} />
          <h2 className="mt-8 text-xl font-semibold">Workspace plans</h2>
          {planChoice && !loading && !selectedPlan && <p role="status">This plan is unavailable. Choose an available option below.</p>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">{plans.map(p => <MagicBentoPanel key={p.id} bodyClassName="space-y-3 p-5">
            <h3 className="font-semibold">{p.label}</h3>
            <p>{formatInr(p.totalInr)} · {p.includedInterviews} interviews for {p.months} {p.months === 1 ? 'month' : 'months'}</p>
            <button className="r1-btn-secondary" onClick={() => { setPlanChoice(p.id); setCheckoutOpen(true); }}>Review {p.label} checkout</button>
          </MagicBentoPanel>)}</div>
        </>
      )}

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
                            ? `${ord.quantity || 1} interviews ${ord.duration_minutes ? '(' + ord.duration_minutes + 'm)' : ''}`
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
        open={checkoutOpen && (!planChoice || !!selectedPlan) && !loading}
        plan={selectedPlan}
        offer={offer}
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
