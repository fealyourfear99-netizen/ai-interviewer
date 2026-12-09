import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { priceInRupees } from '@/lib/money';
import { ArrowRight, Check } from 'lucide-react';
import { RevealBlock } from '@/components/home/RevealBlock';
import MagicBento from '@/components/reactbits/MagicBento';

interface PricingTeaserSectionProps {
  onActionPreview: (actionLabel: string) => void;
}

interface PlanTier {
  id: string;
  tag: string;
  name: string;
  price: number;
  unit: string;
  summary: string;
  highlighted?: boolean;
  ctaLabel: string;
  features: string[];
}

const PLANS: PlanTier[] = [
  {
    id: 'starter',
    tag: 'Starter',
    name: 'Pay-As-You-Go',
    price: 0.5,
    unit: '/ interview min',
    summary: 'Ideal for small teams hiring occasionally without any monthly subscription.',
    ctaLabel: 'Start with 10 free interviews',
    features: [
      '10 free interviews on signup',
      'Ready-to-use job templates',
      'Clear scorecards & shareable links',
      'Never expires — use anytime',
    ],
  },
  {
    id: 'growth',
    tag: 'Recommended',
    name: 'Growth Team',
    price: 49,
    unit: '/ month',
    summary: 'For growing companies running regular weekly interviews across open roles.',
    highlighted: true,
    ctaLabel: 'Start free trial',
    features: [
      '200 interview minutes every month',
      'Custom questions for any role',
      'Invite up to 5 teammates to review',
      'Side-by-side candidate ranking list',
    ],
  },
  {
    id: 'scale',
    tag: 'Scale',
    name: 'High Volume',
    price: 149,
    unit: '/ month',
    summary: 'For busy recruiting teams needing a branded careers page and extra minutes.',
    ctaLabel: 'Choose High Volume',
    features: [
      '800 interview minutes every month',
      'Branded company careers page',
      'Unlimited team reviewers & notes',
      'Priority email & onboarding help',
    ],
  },
];

export function PricingTeaserSection({ onActionPreview }: PricingTeaserSectionProps) {
  const [rate, setRate] = useState<number>();
  useEffect(() => {
    apiFetch<{ usdToInrRate: number }>('/billing/pricing', { skipAuth: true })
      .then(data => setRate(data.usdToInrRate)).catch(() => setRate(undefined));
  }, []);
  return (
    <section
      id="pricing"
      className="r1-section border-b border-[var(--border)] bg-[var(--surface)]"
      aria-labelledby="pricing-heading"
    >
      <div className="r1-container">
        <RevealBlock className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-[60ch]">
            <h2
              id="pricing-heading"
              className="mt-2.5 font-display text-[38px] leading-[1.06] tracking-[-0.02em] text-[var(--text)] md:text-[46px]"
            >
              Interview plans and pricing
            </h2>
          </div>
          <p className="max-w-[42ch] text-[16px] leading-[1.6] text-[var(--muted)]">
            If a candidate never opens their link, you never pay a cent. Start with 10 free screens.
          </p>
        </RevealBlock>

        <RevealBlock className="mt-10" delayIndex={1}>
          <MagicBento
            columns={3}
            minCellWidth={260}
            rowHeight={340}
            autoHeight
            interactive
            enableTilt={false}
            intro={false}
            textAutoHide={false}
            gap={18}
            radius={14}
            items={PLANS.map((plan) => ({
              id: plan.id,
              title: plan.name,
              content: (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                        {plan.tag}
                      </span>
                      {plan.highlighted && (
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            color: 'var(--accent)',
                            backgroundColor: 'var(--accent-tint)',
                          }}
                        >
                          Most popular
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 text-[20px] font-semibold text-[var(--text)]">{plan.name}</h3>

                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span className="font-display text-[44px] leading-none text-[var(--text)] tabular-nums">
                        {priceInRupees(plan.price, rate)}
                      </span>
                      <span className="text-[14px] text-[var(--muted)]">{plan.unit}</span>
                    </div>

                    <p className="mt-3 text-[15px] leading-[1.55] text-[var(--muted)]">
                      {plan.summary}
                    </p>

                    <ul className="mt-6 list-none space-y-2.5 border-t border-[var(--border)] p-0 pt-5 text-[14px]">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5 text-[var(--text)]">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                            aria-hidden="true"
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-7">
                    {plan.highlighted ? (
                      <button
                        type="button"
                        onClick={() => onActionPreview('Start free trial')}
                        className="r1-btn-primary w-full"
                      >
                        {plan.ctaLabel}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onActionPreview(plan.ctaLabel)}
                        className={plan.id === 'starter' ? 'r1-btn-primary w-full' : 'r1-btn-secondary w-full'}
                      >
                        {plan.ctaLabel}
                      </button>
                    )}
                  </div>
                </div>
              ),
            }))}
          />
        </RevealBlock>
      </div>
    </section>
  );
}
