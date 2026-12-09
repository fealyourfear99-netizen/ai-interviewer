import { priceInRupees } from '@/lib/money';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, Check } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useAuth } from '@/contexts/AuthContext';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

interface DurationTier {
  minutes: number;
  label?: string;
  subtitle?: string;
  priceUsd?: number;
  pricePerInterviewUsd?: number;
  unitPriceUsd?: number;
}

interface SubscriptionPlan {
  id: string;
  name?: string;
  label?: string;
  subtitle?: string;
  months?: number;
  popular?: boolean;
  savingsLabel?: string | null;
  priceUsd: number;
  includedInterviews: number;
  costPerInterview?: number;
  description?: string;
  features?: string[];
}

interface PricingPayload {
  usdToInrRate?: number;
  durationTiers: DurationTier[];
  subscriptionPlans: SubscriptionPlan[];
  bulkRule?: { description: string; example: string };
}

interface QuotePayload {
  quantity: number;
  billedQuantity?: number;
  freeInterviews?: number;
  durationMinutes: number;
  unitPriceUsd: number;
  totalUsd: number;
}

export function PricingPage() {
  useDocumentHead({
    title: 'Pricing & Per-Interview Estimator — RoundOne AI',
    description:
      'Transparent pay-as-you-go bundles and monthly hiring workspace plans with live per-interview estimation.',
  });

  const { isAuthenticated } = useAuth();
  const [pricing, setPricing] = useState<PricingPayload | null>(null);
  const [quantity, setQuantity] = useState(20);
  const [minutes, setMinutes] = useState(30);
  const bundlePath = `/app/billing?quantity=${quantity}&minutes=${minutes}`;
  const [quote, setQuote] = useState<QuotePayload | null>(null);

  useEffect(() => {
    apiFetch<PricingPayload>('/billing/pricing', { skipAuth: true })
      .then((res) => setPricing(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setQuote(null);
    apiFetch<QuotePayload>('/billing/quote', {
      method: 'POST',
      skipAuth: true,
      signal: controller.signal,
      body: JSON.stringify({ type: 'pay_per_use', quantity, minutes }),
    })
      .then((q) => { if (!controller.signal.aborted) setQuote(q); })
      .catch(() => {});
    return () => controller.abort();
  }, [quantity, minutes]);

  const inr = (usd: number) => priceInRupees(usd, pricing?.usdToInrRate);
  const plans = pricing?.subscriptionPlans || [];
  const tiers = pricing?.durationTiers || [
    { minutes: 15, unitPriceUsd: 0.75 },
    { minutes: 30, unitPriceUsd: 1.5 },
    { minutes: 45, unitPriceUsd: 2.25 },
    { minutes: 60, unitPriceUsd: 3.0 },
  ];

  return (
    <PageShell>
      <section className="r1-section border-b border-[var(--border)]">
        <div className="r1-container">
          <h1 className="mt-2.5 max-w-[18ch] font-display text-[44px] leading-[1.03] tracking-[-0.02em] text-[var(--text)] md:text-[60px]">
            Plans for your hiring team
          </h1>
          <p className="mt-4 max-w-[60ch] text-[17px] leading-[1.6] text-[var(--muted)]">
            Start with 10 free interviews. Credits apply when an interview is completed.
          </p>

          {/* Interactive Estimator */}
          <MagicBentoPanel className="mt-12" radius={14}>
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3 font-mono text-[11px] uppercase tracking-[0.08em]"
              style={{ backgroundColor: 'var(--code-surface)', color: 'var(--code-text)' }}
            >
              <span className="inline-flex items-center gap-2">
                <Calculator className="h-3.5 w-3.5 text-[var(--accent)]" />
                Interview cost calculator
              </span>
              <span style={{ color: 'var(--code-muted)' }}>
                {pricing?.bulkRule?.description || 'Buy 10 interviews → get 1 FREE'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-8 p-6 sm:p-8 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <div>
                  <label className="block font-mono text-[12px] uppercase tracking-[0.06em] text-[var(--muted)]">
                    Interview Duration Tier
                  </label>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {tiers.map((t) => {
                      const active = t.minutes === minutes;
                      return (
                        <button
                          key={t.minutes}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setMinutes(t.minutes)}
                          className="rounded-[8px] border px-3 py-2.5 text-left transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg)',
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          <div className="font-mono text-[14px] font-semibold text-[var(--text)]">
                            {t.label || `${t.minutes} min`}
                            <span aria-hidden="true" className="r1-duration-track"><i style={{ width: `${t.minutes / Math.max(...tiers.map(tier => tier.minutes), 1) * 100}%` }} /></span>
                          </div>
                          <div className="font-mono text-[12px] text-[var(--muted)]">
                            {inr(
                              t.priceUsd ??
                              t.pricePerInterviewUsd ??
                              t.unitPriceUsd ??
                              t.minutes * 0.05
                            )}{' '}
                            / call
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between font-mono text-[12px] uppercase tracking-[0.06em]">
                    <span className="text-[var(--muted)]">Candidate Screen Credits</span>
                    <span className="font-semibold text-[var(--text)]">{quantity} screens</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Number of interview credits"
                    min={5}
                    max={150}
                    step={5}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="mt-3 w-full accent-[var(--accent)]"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[11px] text-[var(--muted)]">
                    <span>5 screens</span>
                    <span>50 screens</span>
                    <span>100 screens</span>
                    <span>150 screens</span>
                  </div>
                </div>
              </div>

              <MagicBentoPanel
                tone="subtle"
                className="lg:col-span-5"
                bodyClassName="flex h-full flex-col justify-between p-6"
                radius={12}
              >
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">
                    Estimated Pack Total
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-display text-[48px] leading-none text-[var(--text)] tabular-nums">
                      {quote ? inr(quote.totalUsd) : '—'}
                    </span>
                    <span className="font-mono text-[13px] text-[var(--muted)]">INR one-time</span>
                  </div>

                  <dl className="mt-5 space-y-2 border-t border-[var(--border)] pt-4 font-mono text-[12px]">
                    <div className="flex justify-between">
                      <dt className="text-[var(--muted)]">Total interviews unlocked</dt>
                      <dd className="m-0 font-semibold text-[var(--text)]">{quantity}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--muted)]">Bulk bonus included</dt>
                      <dd className="m-0 font-semibold" style={{ color: 'var(--status-green-text)' }}>
                        {quote?.freeInterviews ?? Math.floor(quantity / 10)} free
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-6">
                  <Link
                    to={isAuthenticated ? bundlePath : `/signup?next=${encodeURIComponent(bundlePath)}`}
                    className="r1-btn-primary w-full no-underline"
                  >
                    {isAuthenticated ? 'Purchase bundle in billing' : 'Start 10 free interviews'}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </MagicBentoPanel>
            </div>
          </MagicBentoPanel>

          {/* Subscription Plans */}
          <div className="mt-14">
            <h2 className="font-display text-[36px] leading-tight text-[var(--text)]">
              Workspace subscriptions
            </h2>
            <MagicBento
              className="mt-6"
              columns={3}
              minCellWidth={260}
              rowHeight={300}
              autoHeight
              interactive
              enableTilt={false}
              intro={false}
              textAutoHide={false}
              gap={18}
              radius={14}
              items={plans.map((plan, idx) => {
                const featured = Boolean(plan.popular) || idx === 1;
                return {
                  id: plan.id,
                  title: plan.label || plan.name || plan.id,
                  content: (
                    <div className="flex h-full flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                            {plan.includedInterviews} screens total
                          </span>
                          {featured && (
                            <span
                              className="rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase"
                              style={{
                                color: 'var(--accent)',
                                backgroundColor: 'var(--accent-tint)',
                              }}
                            >
                              {plan.savingsLabel?.replace(/\$(\d+(?:\.\d+)?)/g, (_, value: string) => inr(Number(value))) || 'Recommended'}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-3 text-[20px] font-semibold text-[var(--text)]">
                          {plan.label || plan.name || plan.id}
                        </h3>
                        <div className="mt-3 flex items-baseline gap-1.5">
                          <span className="font-display text-[42px] leading-none text-[var(--text)]">
                            {inr(plan.priceUsd)}
                          </span>
                          <span className="font-mono text-[13px] text-[var(--muted)]">
                            / {plan.months && plan.months > 1 ? `${plan.months} mos` : 'month'}
                          </span>
                        </div>
                        {(plan.subtitle || plan.description) && (
                          <p className="mt-3 text-[14px] text-[var(--muted)]">
                            {plan.subtitle || plan.description}
                          </p>
                        )}
                        {Array.isArray(plan.features) && plan.features.length > 0 && (
                          <ul className="mt-5 list-none space-y-2 border-t border-[var(--border)] p-0 pt-4 text-[14px]">
                            {plan.features.map((f) => (
                              <li key={f} className="flex items-start gap-2">
                                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="mt-6">
                        <Link
                          to={isAuthenticated ? '/app/billing' : '/signup'}
                          className={`${featured ? 'r1-btn-primary' : 'r1-btn-secondary'} w-full no-underline`}
                        >
                          {isAuthenticated ? 'Select in billing' : 'Start free trial'}
                        </Link>
                      </div>
                    </div>
                  ),
                };
              })}
            />
          </div>
        </div>
      </section>
    </PageShell>
  );
}
